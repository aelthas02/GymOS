import { Injectable } from '@nestjs/common';
import { Leads } from '../../leads/application/leads';
import { Consentimentos } from '../../platform/application/protecao-de-dados';
import { FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import {
  DIAS_PADRAO,
  diasDeAniversario,
  nomeDoPublico,
  type Publico,
  selecionarAlunos,
  TIPOS_DE_PUBLICO,
  validarPublico,
} from '../domain/publico';
import { cabeNoLimite, semanaDe } from '../domain/regras';
import {
  AlunosDoMarketing,
  RepositorioDeConfiguracaoDoMarketing,
  RepositorioDeEnvios,
} from './portas';

export interface AlunosDoPublico {
  /** Alcançados pela regra e com aceite de marketing. */
  comAceite: string[];
  /** Alcançados pela regra, mas sem aceite: ficam fora de todo público. */
  semConsentimento: number;
}

export interface ContagemDoPublico {
  publico: Publico;
  nome: string;
  /** Quantos receberiam agora: com aceite e dentro do limite da semana. */
  elegiveis: number;
  semConsentimento: number;
  foraDoLimite: number;
}

/**
 * Públicos dinâmicos: recalculados a cada leitura. Quem não aceitou marketing não entra em nenhum
 * (as mensagens transacionais, como a cobrança, são de outros módulos e continuam saindo).
 */
@Injectable()
export class PublicosDoMarketing {
  constructor(
    private readonly alunos: AlunosDoMarketing,
    private readonly consentimentos: Consentimentos,
    private readonly envios: RepositorioDeEnvios,
    private readonly configuracao: RepositorioDeConfiguracaoDoMarketing,
    private readonly leads: Leads,
    private readonly relogio: Relogio,
  ) {}

  /** Os alunos que a regra alcança hoje, antes do consentimento. */
  async alcancados(publico: Publico): Promise<string[]> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    if (publico.tipo === 'aniversariantes') {
      return this.alunos.aniversariantes(diasDeAniversario(hoje));
    }
    if (publico.tipo === 'leads') {
      return [];
    }
    return selecionarAlunos(publico, await this.alunos.candidatos(), hoje);
  }

  async comConsentimento(alunoIds: readonly string[]): Promise<AlunosDoPublico> {
    const comAceite = await this.consentimentos.elegiveis(alunoIds, 'marketing');
    return { comAceite, semConsentimento: alunoIds.length - comAceite.length };
  }

  async resolver(publico: Publico): Promise<AlunosDoPublico> {
    return this.comConsentimento(await this.alcancados(publico));
  }

  async contar(pedido: Publico): Promise<ContagemDoPublico> {
    const publico = validarPublico(pedido);
    const base = { publico, nome: nomeDoPublico(publico) };
    if (publico.tipo === 'leads') {
      // Lead não é aluno e não tem aceite de marketing registrado: nenhum pode receber em massa.
      return {
        ...base,
        elegiveis: 0,
        semConsentimento: await this.leadsAbertos(),
        foraDoLimite: 0,
      };
    }
    const { comAceite, semConsentimento } = await this.resolver(publico);
    const { regras } = await this.configuracao.obter();
    const { de, ate } = semanaDe(this.relogio.agora());
    const enviadas = await this.envios.enviadasPorAluno(comAceite, de, ate);
    const elegiveis = comAceite.filter((id) =>
      cabeNoLimite(enviadas.get(id) ?? 0, regras.limitePorSemana),
    ).length;
    return { ...base, elegiveis, semConsentimento, foraDoLimite: comAceite.length - elegiveis };
  }

  /** Os cinco públicos com os dias padrão ("Vencem em 3 dias · 11 alunos"). */
  async todos(): Promise<ContagemDoPublico[]> {
    const contagens: ContagemDoPublico[] = [];
    // Em sequência: a transação do tenant tem uma conexão só.
    for (const tipo of TIPOS_DE_PUBLICO) {
      contagens.push(await this.contar({ tipo, dias: DIAS_PADRAO[tipo] }));
    }
    return contagens;
  }

  private async leadsAbertos(): Promise<number> {
    let total = 0;
    for (const situacao of ['novo', 'respondido'] as const) {
      let cursor: string | undefined;
      do {
        const pagina = await this.leads.listar(
          { situacao },
          { limite: 100, ...(cursor ? { cursor } : {}) },
        );
        total += pagina.itens.length;
        cursor = pagina.proximoCursor ?? undefined;
      } while (cursor);
    }
    return total;
  }
}

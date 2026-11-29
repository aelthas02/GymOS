import { Injectable } from '@nestjs/common';
import { Frequencia } from '../../acesso/application/frequencia';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { ConfiguracaoDosContratos, Contratos } from '../../alunos/application/contratos';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import { diasEntre } from '../../alunos/domain/datas';
import { Parcelas } from '../../cobranca/application/parcelas';
import { diasDeAtrasoDaParcela, saldo, SITUACOES_A_RECEBER } from '../../cobranca/domain/parcela';
import { Mensageria } from '../../integracoes/application/mensageria';
import {
  type Mensagem,
  RepositorioDeMensagens,
  type ResultadoDoEnvio,
} from '../../integracoes/application/portas';
import { type DataCivil, dataCivilEm, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import {
  type FatosDosAlunos,
  type FiltroDeConversa,
  ordenarConversas,
  passaNoFiltro,
  previaDaConversa,
  situacaoDe,
  type SituacaoNoAtendimento,
} from '../domain/atendimento';
import { AtendimentoInvalidoError, AlunoDaRecepcaoNaoEncontradoError } from './erros';

export const CONVERSAS_POR_PAGINA = 30;
const MENSAGENS_DA_CONVERSA = 100;
/** A busca por aluno olha o cadastro inteiro, até este tanto de nomes. */
const RESULTADOS_DA_BUSCA = 100;

export interface CobrancaDeHoje {
  alunoId: string;
  nome: string;
  situacao: 'em_atraso' | 'a_vencer';
  /** Dias de atraso ou dias até vencer. */
  dias: number;
}

export interface Conversa {
  alunoId: string;
  nome: string;
  situacao: SituacaoNoAtendimento;
  previa: string;
}

export interface PaginaDeConversas {
  itens: Conversa[];
  contadores: Record<Exclude<FiltroDeConversa, 'todos'>, number>;
  proximoCursor: string | null;
}

export interface DetalheDaConversa {
  aluno: { id: string; nome: string; telefone: string | null; planoNome: string | null };
  situacao: SituacaoNoAtendimento;
  diasDeAtraso: number;
  /** Da mais antiga para a mais nova. */
  mensagens: Mensagem[];
  resumo: {
    /** Valor da parcela em foco. */
    valorCentavos: number | null;
    vencimento: DataCivil | null;
    /** Saldo vencido; sem atraso, o saldo da próxima parcela. */
    emAbertoCentavos: number;
    ultimaPresenca: DataCivil | null;
  };
  /** Em tolerância: "Contrato encerra em N dias se o pagamento não entrar" (T15a). */
  avisoDeEncerramento: { encerraEmDias: number; toleranciaDias: number } | null;
  /** A parcela das ações rápidas e do balcão: a mais antiga a receber. */
  parcela: { id: string; saldoCentavos: number; vencimento: DataCivil } | null;
}

function lerPosicao(cursor: string | undefined): number {
  if (cursor === undefined) {
    return 0;
  }
  const posicao = Number(Buffer.from(cursor, 'base64url').toString('utf8'));
  if (!Number.isSafeInteger(posicao) || posicao < 0) {
    throw new AtendimentoInvalidoError('Cursor inválido.');
  }
  return posicao;
}

/**
 * Recepção (T18): "Cobranças de hoje" e "Falar com aluno". Só compõe leituras dos domínios donos
 * (cobrança, contratos, frequência e mensageria); cobrar, adiar e receber são os casos de uso do T19.
 */
@Injectable()
export class AtendimentoDaRecepcao {
  constructor(
    private readonly parcelas: Parcelas,
    private readonly contratos: Contratos,
    private readonly configuracao: ConfiguracaoDosContratos,
    private readonly alunos: RepositorioDeAlunos,
    private readonly frequencia: Frequencia,
    private readonly mensagens: RepositorioDeMensagens,
    private readonly mensageria: Mensageria,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  private hoje(): DataCivil {
    return this.relogio.hojeEm(FUSO_PADRAO);
  }

  private async cobrancas(): Promise<Pick<FatosDosAlunos, 'atrasados' | 'aVencer'>> {
    const atrasados = new Map<string, number>();
    for (const item of await this.parcelas.pendencias()) {
      if (item.tipo === 'mensalidade_em_atraso') {
        atrasados.set(item.alunoId, Math.max(item.diasDeAtraso, atrasados.get(item.alunoId) ?? 0));
      }
    }
    const aVencer = new Map(
      (await this.contratos.aVencer())
        .filter((item) => !atrasados.has(item.alunoId))
        .map((item) => [item.alunoId, item.dias]),
    );
    return { atrasados, aVencer };
  }

  /** Em atraso (o mais antigo primeiro) e depois a vencer (o mais próximo primeiro). */
  async cobrancasDeHoje(): Promise<CobrancaDeHoje[]> {
    const { atrasados, aVencer } = await this.cobrancas();
    const linhas = [
      ...[...atrasados]
        .sort(([, a], [, b]) => b - a)
        .map(([alunoId, dias]) => ({ alunoId, dias, situacao: 'em_atraso' as const })),
      ...[...aVencer]
        .sort(([, a], [, b]) => a - b)
        .map(([alunoId, dias]) => ({ alunoId, dias, situacao: 'a_vencer' as const })),
    ];
    const resumos = await this.alunos.resumos(linhas.map((linha) => linha.alunoId));
    return linhas.flatMap((linha) => {
      const nome = resumos.get(linha.alunoId)?.nome;
      return nome ? [{ ...linha, nome }] : [];
    });
  }

  async conversas(consulta: {
    filtro: FiltroDeConversa;
    busca?: string;
    limite?: number;
    cursor?: string;
  }): Promise<PaginaDeConversas> {
    const inicio = lerPosicao(consulta.cursor);
    const limite = consulta.limite ?? CONVERSAS_POR_PAGINA;
    const hoje = this.hoje();
    const fatos: FatosDosAlunos = {
      ...(await this.cobrancas()),
      semTreinar: await this.frequencia.semTreinar(),
    };
    const ultimas = new Map(
      (await this.mensagens.ultimasPorAluno()).map((m) => [m.alunoId as string, m]),
    );
    const respostas = new Map(
      (await this.mensagens.ultimasPorAluno('recebida')).map((m) => [m.alunoId as string, m]),
    );
    const busca = consulta.busca?.trim() ?? '';
    // Sem busca, a lista é de quem precisa de atenção ou já conversou.
    const candidatos =
      busca === ''
        ? [
            ...new Set([
              ...fatos.atrasados.keys(),
              ...fatos.aVencer.keys(),
              ...fatos.semTreinar.keys(),
              ...ultimas.keys(),
            ]),
          ]
        : (await this.alunos.listar({ busca }, { limite: RESULTADOS_DA_BUSCA }, hoje)).itens.map(
            (item) => item.id,
          );
    // Quem foi excluído some da lista e dos contadores.
    const resumos = await this.alunos.resumos(candidatos);
    const existentes = candidatos.filter((id) => resumos.has(id));
    const ordenadas = ordenarConversas(
      existentes
        .filter((id) => passaNoFiltro(id, consulta.filtro, fatos))
        .map((alunoId) => ({ alunoId, ultimaEm: ultimas.get(alunoId)?.criadoEm ?? null })),
      fatos,
    );
    const pagina = ordenadas.slice(inicio, inicio + limite);
    const haDias = (instante: Date): number =>
      Math.max(0, diasEntre(dataCivilEm(instante, FUSO_PADRAO), hoje));

    return {
      itens: pagina.map(({ alunoId }) => {
        const situacao = situacaoDe(alunoId, fatos);
        const ultima = ultimas.get(alunoId);
        const resposta = respostas.get(alunoId);
        return {
          alunoId,
          nome: resumos.get(alunoId)?.nome ?? '',
          situacao,
          previa: previaDaConversa({
            situacao,
            dias:
              fatos.atrasados.get(alunoId) ??
              fatos.aVencer.get(alunoId) ??
              fatos.semTreinar.get(alunoId) ??
              null,
            respostaRecente: resposta && haDias(resposta.criadoEm) <= 1 ? resposta.texto : null,
            enviada:
              ultima?.direcao === 'enviada'
                ? { haDias: haDias(ultima.criadoEm), falhou: ultima.estado === 'falha' }
                : null,
          }),
        };
      }),
      contadores: await this.contadores(fatos),
      proximoCursor:
        ordenadas.length > inicio + limite
          ? Buffer.from(String(inicio + limite)).toString('base64url')
          : null,
    };
  }

  /** Os contadores dos filtros são da academia inteira, com ou sem busca. */
  private async contadores(fatos: FatosDosAlunos): Promise<PaginaDeConversas['contadores']> {
    const ids = [...new Set([...fatos.semTreinar.keys(), ...fatos.atrasados.keys()])];
    const existentes = await this.alunos.resumos(ids);
    return {
      em_atraso: [...fatos.atrasados.keys()].filter((id) => existentes.has(id)).length,
      a_vencer: fatos.aVencer.size,
      sem_treinar: [...fatos.semTreinar.keys()].filter((id) => existentes.has(id)).length,
    };
  }

  async conversa(alunoId: string): Promise<DetalheDaConversa> {
    const contato = await this.alunos.contato(alunoId);
    if (!contato) {
      throw new AlunoDaRecepcaoNaoEncontradoError();
    }
    const hoje = this.hoje();
    // Em série: todas as leituras usam a conexão da transação.
    const situacaoDoContrato = await this.contratos.situacao(alunoId);
    const aReceber = (await this.parcelas.doAluno(alunoId))
      .filter((parcela) => SITUACOES_A_RECEBER.includes(parcela.situacao) && saldo(parcela) > 0)
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const emFoco = aReceber[0] ?? null;
    const diasDeAtraso = emFoco ? diasDeAtrasoDaParcela(emFoco, hoje) : 0;
    const vencidas = aReceber.filter((parcela) => parcela.vencimento < hoje);
    const mensagens = (await this.mensagens.doAluno(alunoId))
      .filter((mensagem) => mensagem.estado !== 'recusada')
      .slice(0, MENSAGENS_DA_CONVERSA)
      .reverse();
    const ultimaPresenca = await this.frequencia.ultimaPresenca(alunoId);
    const semTreinar = await this.frequencia.semTreinar();
    const encerraEmDias = situacaoDoContrato.avaliacao?.encerraEmDias ?? null;

    let situacao: SituacaoNoAtendimento = semTreinar.has(alunoId) ? 'sem_treinar' : 'em_dia';
    if (diasDeAtraso > 0) {
      situacao = 'em_atraso';
    } else if (situacaoDoContrato.situacaoDeVencimento === 'a_vencer') {
      situacao = 'a_vencer';
    }

    return {
      aluno: {
        id: alunoId,
        nome: contato.nome,
        telefone: contato.telefone,
        planoNome: situacaoDoContrato.contrato?.planoNome ?? null,
      },
      situacao,
      diasDeAtraso,
      mensagens,
      resumo: {
        valorCentavos: emFoco?.valorCentavos ?? null,
        vencimento: emFoco?.vencimento ?? null,
        emAbertoCentavos:
          vencidas.length > 0
            ? vencidas.reduce((total, parcela) => total + saldo(parcela), 0)
            : emFoco
              ? saldo(emFoco)
              : 0,
        ultimaPresenca,
      },
      avisoDeEncerramento:
        encerraEmDias === null
          ? null
          : { encerraEmDias, toleranciaDias: (await this.configuracao.obter()).toleranciaDias },
      parcela: emFoco
        ? { id: emFoco.id, saldoCentavos: saldo(emFoco), vencimento: emFoco.vencimento }
        : null,
    };
  }

  /**
   * Mensagem escrita pela Recepção: transacional (atendimento), no canal que a Mensageria escolher.
   * Recusa não lança: volta no resultado, para a tela explicar.
   */
  async enviarMensagem(
    executor: Executor,
    alunoId: string,
    texto: string,
  ): Promise<ResultadoDoEnvio> {
    const nome = await this.alunos.nome(alunoId);
    if (!nome) {
      throw new AlunoDaRecepcaoNaoEncontradoError();
    }
    const limpo = texto.trim();
    if (limpo === '') {
      throw new AtendimentoInvalidoError('Escreva a mensagem.');
    }
    const resultado = await this.mensageria.enviar({
      alunoId,
      finalidade: 'transacional',
      contexto: 'cobranca',
      modelo: limpo,
    });
    if (resultado.enviada) {
      await this.atividade.registrar(executor, {
        acao: 'enviou-mensagem-ao-aluno',
        detalhe: nome,
      });
    }
    return resultado;
  }
}

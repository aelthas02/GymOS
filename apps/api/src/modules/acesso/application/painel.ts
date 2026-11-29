import { Injectable } from '@nestjs/common';
import { type MotivoDeNegacao, rotuloDoMotivo } from '@gymos/shared-acesso';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { type Executor, AutoriaDoAcesso } from './autoria';
import { RegistroDeAcessoInvalidoError } from './erros';
import {
  type Acesso,
  AlunosParaAcesso,
  type PosicaoDoAcesso,
  RepositorioDeAcessos,
  RepositorioDeConfiguracaoDeAcesso,
} from './portas';

/** Sem saída registrada, a entrada deixa de contar em "Na academia agora" depois deste tempo. */
export const PERMANENCIA_MAXIMA_HORAS = 3;
export const CAPACIDADE_MAXIMA = 100_000;
const ATRASADOS_NOS_ALERTAS = 10;

export type AcessoRecente = Acesso & {
  nome: string | null;
  planoNome: string | null;
  motivoTexto: string | null;
};

export interface PaginaDeAcessosRecentes {
  itens: AcessoRecente[];
  proximoCursor: string | null;
}

export interface OcupacaoAgora {
  presentes: number;
  capacidade: number | null;
  permanenciaMaximaHoras: number;
}

export interface TentativaComAtraso {
  alunoId: string;
  nome: string;
  /** Atraso de hoje, da Cobrança (ADR-018); zero quando o aluno já regularizou. */
  diasDeAtraso: number;
  tentativaEm: Date;
}

export interface AlertasDoDia {
  dia: DataCivil;
  atrasados: TentativaComAtraso[];
  negados: number;
  negadosPorMotivo: { motivo: MotivoDeNegacao; motivoTexto: string; quantidade: number }[];
}

function lerPosicao(cursor: string): PosicaoDoAcesso {
  try {
    const { r, i } = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      r: unknown;
      i: unknown;
    };
    if (typeof r === 'string' && typeof i === 'string' && /^[0-9a-f-]{36}$/i.test(i)) {
      const registradoEm = new Date(r);
      if (!Number.isNaN(registradoEm.getTime())) {
        return { registradoEm, id: i };
      }
    }
  } catch {
    // cai no erro abaixo
  }
  throw new RegistroDeAcessoInvalidoError('Cursor inválido.');
}

const escreverPosicao = ({ registradoEm, id }: PosicaoDoAcesso): string =>
  Buffer.from(JSON.stringify({ r: registradoEm.toISOString(), i: id })).toString('base64url');

/** Leituras da aba "Acessos ao vivo" (T23c): o que já aconteceu hoje, para somar ao tempo real. */
@Injectable()
export class PainelDeAcessos {
  constructor(
    private readonly acessos: RepositorioDeAcessos,
    private readonly alunos: AlunosParaAcesso,
    private readonly configuracao: RepositorioDeConfiguracaoDeAcesso,
    private readonly autoria: AutoriaDoAcesso,
    private readonly relogio: Relogio,
  ) {}

  private hoje(): DataCivil {
    return this.relogio.hojeEm(FUSO_PADRAO);
  }

  /** "Acessos de agora": os de hoje, do mais novo ao mais antigo. Abre a lista e repõe o que o SSE perdeu. */
  async recentes(paginacao: { limite: number; cursor?: string }): Promise<PaginaDeAcessosRecentes> {
    const linhas = await this.acessos.recentesDoDia(this.hoje(), {
      limite: paginacao.limite + 1,
      antes: paginacao.cursor ? lerPosicao(paginacao.cursor) : undefined,
    });
    const pagina = linhas.slice(0, paginacao.limite);
    const alunoIds = [
      ...new Set(pagina.flatMap((acesso) => (acesso.alunoId ? [acesso.alunoId] : []))),
    ];
    const resumos = await this.alunos.resumos(alunoIds);
    const planos = await this.alunos.nomesDosPlanos(alunoIds);
    const ultimo = pagina.at(-1);
    return {
      itens: pagina.map((acesso) => ({
        ...acesso,
        nome: (acesso.alunoId ? resumos.get(acesso.alunoId)?.nome : null) ?? null,
        planoNome: (acesso.alunoId ? planos.get(acesso.alunoId) : null) ?? null,
        motivoTexto: acesso.motivo ? rotuloDoMotivo(acesso.motivo) : null,
      })),
      proximoCursor: linhas.length > paginacao.limite && ultimo ? escreverPosicao(ultimo) : null,
    };
  }

  /**
   * Quem está dentro: o aluno cuja última passagem liberada de hoje é uma entrada de até
   * `PERMANENCIA_MAXIMA_HORAS` atrás (nem toda academia registra a saída).
   */
  async ocupacao(): Promise<OcupacaoAgora> {
    const agora = this.relogio.agora();
    const passagens = await this.acessos.passagensDoDia(this.hoje(), agora);
    const ultima = new Map(passagens.map((passagem) => [passagem.alunoId, passagem]));
    const limite = agora.getTime() - PERMANENCIA_MAXIMA_HORAS * 3_600_000;
    const presentes = [...ultima.values()].filter(
      (passagem) => passagem.direcao === 'entrada' && passagem.registradoEm.getTime() >= limite,
    ).length;
    return {
      presentes,
      capacidade: await this.configuracao.capacidade(),
      permanenciaMaximaHoras: PERMANENCIA_MAXIMA_HORAS,
    };
  }

  async definirCapacidade(executor: Executor, capacidade: number | null): Promise<OcupacaoAgora> {
    if (
      capacidade !== null &&
      !(Number.isSafeInteger(capacidade) && capacidade >= 1 && capacidade <= CAPACIDADE_MAXIMA)
    ) {
      throw new RegistroDeAcessoInvalidoError(`A capacidade vai de 1 a ${CAPACIDADE_MAXIMA}.`);
    }
    await this.configuracao.salvarCapacidade(capacidade);
    await this.autoria.registrar(executor, {
      acao: 'alterou-capacidade-da-academia',
      detalhe: capacidade === null ? 'Capacidade não informada' : `Capacidade: ${capacidade}`,
    });
    return this.ocupacao();
  }

  /** Os negados de hoje: quem tentou entrar com atraso (e há quantos dias) e o total por motivo. */
  async alertasDoDia(): Promise<AlertasDoDia> {
    const dia = this.hoje();
    const negados = await this.acessos.negadosDoDia(dia);
    const porMotivo = new Map<MotivoDeNegacao, number>();
    const tentativas = new Map<string, Date>();
    for (const { motivo, alunoId, registradoEm } of negados) {
      if (!motivo) {
        continue;
      }
      porMotivo.set(motivo, (porMotivo.get(motivo) ?? 0) + 1);
      // A lista vem da mais nova para a mais antiga: fica a última tentativa de cada aluno.
      if (motivo === 'mensalidade_em_atraso' && alunoId && !tentativas.has(alunoId)) {
        tentativas.set(alunoId, registradoEm);
      }
    }
    const atrasados: TentativaComAtraso[] = [];
    for (const [alunoId, tentativaEm] of [...tentativas].slice(0, ATRASADOS_NOS_ALERTAS)) {
      const contexto = await this.alunos.contexto(alunoId);
      if (contexto) {
        atrasados.push({
          alunoId,
          nome: contexto.nome,
          diasDeAtraso: contexto.diasDeAtraso,
          tentativaEm,
        });
      }
    }
    return {
      dia,
      atrasados,
      negados: negados.length,
      negadosPorMotivo: [...porMotivo]
        .map(([motivo, quantidade]) => ({
          motivo,
          motivoTexto: rotuloDoMotivo(motivo),
          quantidade,
        }))
        .sort((a, b) => b.quantidade - a.quantidade || a.motivo.localeCompare(b.motivo)),
    };
  }
}

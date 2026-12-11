import type { DataCivil } from '../../platform/domain/relogio';
import type { SituacaoDaSessao, SituacaoDoPacote } from '../domain/personal';
import type { OrigemDoAgendamento, QuemCancelou } from './portas-da-nutricao';

// Portas do personal (T30c). Os repositórios rodam no contexto do tenant (RLS). Pacotes e sessões
// não guardam dado de saúde: quem, quando, com quem e a situação.

export interface Pacote {
  id: string;
  alunoId: string;
  /** Quem vendeu o treino: recebe a receita do pacote no Financeiro. */
  professorId: string;
  sessoes: number;
  restantes: number;
  valorCentavos: number;
  compradoEm: DataCivil;
  venceEm: DataCivil;
  situacao: SituacaoDoPacote;
  cobrancaId: string | null;
  pagamentoId: string | null;
}

export type NovoPacote = Omit<Pacote, 'id' | 'pagamentoId'> & { criadoEm: Date };

export abstract class RepositorioDePacotes {
  abstract criar(pacote: NovoPacote): Promise<Pacote>;
  /** Lê travando a linha (FOR UPDATE) até o fim da transação. */
  abstract travar(id: string): Promise<Pacote | null>;
  abstract porCobranca(cobrancaId: string): Promise<Pacote | null>;
  abstract porPagamento(pagamentoId: string): Promise<Pacote | null>;
  abstract atualizar(
    id: string,
    mudanca: { situacao?: SituacaoDoPacote; pagamentoId?: string; cobrancaId?: string },
  ): Promise<Pacote>;
  /**
   * Tira uma sessão do saldo numa instrução condicional (pacote ativo e com saldo): de dois
   * agendamentos simultâneos na última sessão, o segundo espera o primeiro e recebe `false`.
   */
  abstract consumir(id: string): Promise<boolean>;
  abstract devolver(id: string): Promise<void>;
  /** Os não cancelados que ainda estão na validade, do que vence primeiro ao último. */
  abstract vigentes(hoje: DataCivil): Promise<Pacote[]>;
  /** Do que vence primeiro ao último. */
  abstract doAluno(alunoId: string): Promise<Pacote[]>;
  abstract contarDoProfessor(professorId: string): Promise<number>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

export interface Sessao {
  id: string;
  alunoId: string;
  professorId: string;
  pacoteId: string;
  inicio: Date;
  fim: Date;
  situacao: SituacaoDaSessao;
  origem: OrigemDoAgendamento;
  checkInEm: Date | null;
  canceladaEm: Date | null;
  canceladaPor: QuemCancelou | null;
  /** Cancelada fora do prazo: a sessão não voltou ao pacote. */
  consumidaNoCancelamento: boolean;
}

export type NovaSessao = Pick<
  Sessao,
  'alunoId' | 'professorId' | 'pacoteId' | 'inicio' | 'fim' | 'situacao' | 'origem'
> & { criadaEm: Date };

export type MudancaDaSessao = Partial<
  Pick<
    Sessao,
    | 'professorId'
    | 'inicio'
    | 'fim'
    | 'situacao'
    | 'checkInEm'
    | 'canceladaEm'
    | 'canceladaPor'
    | 'consumidaNoCancelamento'
  >
>;

/** Intervalo pedido na agenda; `excetoId` ignora a própria sessão (remarcar). */
export interface IntervaloNaAgenda {
  inicio: Date;
  fim: Date;
  excetoId?: string;
}

export abstract class RepositorioDeSessoes {
  /** Trava a agenda do professor até o fim da transação (mesmo professor não fica em dois lugares). */
  abstract travarAgenda(professorId: string): Promise<void>;
  abstract travar(id: string): Promise<Sessao | null>;
  abstract porId(id: string): Promise<Sessao | null>;
  abstract criar(sessao: NovaSessao): Promise<Sessao>;
  abstract atualizar(id: string, mudanca: MudancaDaSessao): Promise<Sessao>;
  abstract ocupado(professorId: string, intervalo: IntervaloNaAgenda): Promise<boolean>;
  /** O aluno já tem outra sessão (não cancelada) que se sobrepõe ao intervalo. */
  abstract alunoOcupado(alunoId: string, intervalo: IntervaloNaAgenda): Promise<boolean>;
  /** As em aberto que ainda não terminaram, da mais próxima à mais distante. */
  abstract proximas(agora: Date, limite?: number, alunoId?: string): Promise<Sessao[]>;
  /** Quantas não canceladas começam em [de, ate). */
  abstract contarEntre(de: Date, ate: Date): Promise<number>;
  abstract doAluno(alunoId: string): Promise<Sessao[]>;
  abstract contarDoProfessor(professorId: string): Promise<number>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

/** A receita de personal do KPI, lida da Cobrança. */
export abstract class ReceitaDePersonal {
  /** Pagamentos de origem `personal` confirmados em [de, ate), já sem o estornado. */
  abstract entre(de: Date, ate: Date): Promise<number>;
}

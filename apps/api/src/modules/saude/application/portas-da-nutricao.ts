import type { SituacaoDaConsulta, TipoDeConsulta } from '../domain/consulta';
import type { ConteudoDoPlano, SituacaoDoPlano } from '../domain/plano-alimentar';

// Portas da nutrição (T30b). Os repositórios rodam no contexto do tenant (RLS). Do plano alimentar,
// objetivo, calorias e orientações são dado de saúde: cifrados, e cada leitura vai para o log.

export type OrigemDoAgendamento = 'painel' | 'app';
export type QuemCancelou = 'aluno' | 'equipe';

export interface Consulta {
  id: string;
  alunoId: string;
  profissionalId: string;
  tipo: TipoDeConsulta;
  situacao: SituacaoDaConsulta;
  inicio: Date;
  fim: Date;
  origem: OrigemDoAgendamento;
  checkInEm: Date | null;
  canceladaEm: Date | null;
  canceladaPor: QuemCancelou | null;
  /** O aluno cancelou fora do prazo. */
  faltaNoCancelamento: boolean;
  pagamentoId: string | null;
  /** Onde atende ("sala 2"). */
  sala?: string | null;
}

export type NovaConsulta = Pick<
  Consulta,
  'alunoId' | 'profissionalId' | 'tipo' | 'situacao' | 'inicio' | 'fim' | 'origem' | 'sala'
> & { criadaEm: Date };

export type MudancaDaConsulta = Partial<Omit<Consulta, 'id' | 'alunoId' | 'origem' | 'tipo'>>;

export abstract class RepositorioDeConsultas {
  /**
   * Trava a agenda do profissional até o fim da transação: quem agenda confere os horários e grava
   * sem que outro agendamento entre no meio.
   */
  abstract travarAgenda(profissionalId: string): Promise<void>;
  /** Lê travando a linha (FOR UPDATE) até o fim da transação. */
  abstract travar(id: string): Promise<Consulta | null>;
  abstract porId(id: string): Promise<Consulta | null>;
  abstract criar(consulta: NovaConsulta): Promise<Consulta>;
  abstract atualizar(id: string, mudanca: MudancaDaConsulta): Promise<Consulta>;
  /** Há consulta não cancelada do profissional cruzando o intervalo (fora a `excetoId`). */
  abstract ocupado(
    profissionalId: string,
    intervalo: { inicio: Date; fim: Date },
    excetoId?: string,
  ): Promise<boolean>;
  /** As que começam em [de, ate), da mais cedo à mais tarde; com `profissionalId`, só as dele. */
  abstract entre(de: Date, ate: Date, profissionalId?: string): Promise<Consulta[]>;
  /** As em aberto que ainda não terminaram, da mais próxima à mais distante. */
  abstract proximas(agora: Date, limite: number, alunoId?: string): Promise<Consulta[]>;
  abstract temRealizada(alunoId: string): Promise<boolean>;
  /** O começo da última consulta realizada de cada aluno. */
  abstract ultimasRealizadas(): Promise<Map<string, Date>>;
  /** Os alunos com consulta em aberto que ainda não terminou. */
  abstract alunosComConsultaMarcada(agora: Date): Promise<Set<string>>;
  /**
   * Marca "Não compareceu" nas consultas em aberto, sem check-in, que terminaram antes de `agora`.
   * É uma instrução só: não atropela um check-in simultâneo. Devolve quantas mudaram.
   */
  abstract marcarFaltas(agora: Date): Promise<number>;
  abstract doAluno(alunoId: string): Promise<Consulta[]>;
  abstract contarDoProfissional(profissionalId: string): Promise<number>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

/** O que se sabe do plano sem decifrar nada. */
export interface ResumoDoPlano {
  id: string;
  alunoId: string;
  profissionalId: string;
  situacao: SituacaoDoPlano;
  criadoEm: Date;
  enviadoEm: Date | null;
}

export type PlanoAlimentar = ResumoDoPlano & ConteudoDoPlano;

export type NovoPlano = Omit<PlanoAlimentar, 'id'> & { registradoPorId: string | null };

export interface ObjetivoECalorias {
  objetivo: string;
  kcal: number;
}

export abstract class RepositorioDePlanosAlimentares {
  /** Trava os planos do aluno até o fim da transação: um plano atual por aluno. */
  abstract travarDoAluno(alunoId: string): Promise<void>;
  abstract criar(plano: NovoPlano): Promise<ResumoDoPlano>;
  /** Sem decifrar. */
  abstract resumo(id: string): Promise<ResumoDoPlano | null>;
  /** Os não arquivados, do mais novo ao mais antigo. Sem decifrar. */
  abstract atuais(): Promise<ResumoDoPlano[]>;
  /** Os do aluno, do mais novo ao mais antigo. Sem decifrar. */
  abstract resumosDoAluno(alunoId: string): Promise<ResumoDoPlano[]>;
  abstract contarAtivos(): Promise<number>;
  abstract arquivarDoAluno(alunoId: string): Promise<void>;
  abstract atualizar(
    id: string,
    mudanca: { situacao?: SituacaoDoPlano; enviadoEm?: Date },
  ): Promise<ResumoDoPlano>;
  /** Decifra tudo e grava no log de acesso um registro por campo lido, em nome de `quem`. */
  abstract abrir(id: string, quem: string): Promise<PlanoAlimentar | null>;
  /** Objetivo e calorias das linhas da lista: um registro por campo de cada aluno, num insert só. */
  abstract objetivoECaloriasDaLista(
    ids: readonly string[],
    quem: string,
  ): Promise<Map<string, ObjetivoECalorias>>;
  abstract contarDoProfissional(profissionalId: string): Promise<number>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

/** A receita de nutrição do KPI, lida da Cobrança. */
export abstract class ReceitaDeNutricao {
  /** Pagamentos de origem `nutricao` confirmados em [de, ate), já sem o estornado. */
  abstract entre(de: Date, ate: Date): Promise<number>;
}

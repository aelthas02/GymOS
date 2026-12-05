import type { DataCivil } from '../../platform/domain/relogio';
import type { Aula, CorDeAula, DadosDaAula, ModalidadeDeAula } from '../domain/aula';
import type { ConfiguracaoDeAulas } from '../domain/configuracao';
import type { Bloqueio, MotivoDeCancelamento, SituacaoDaReserva } from '../domain/reserva';

// Portas do domínio aulas. Os repositórios usam o cliente transacional do tenant (RLS).

export type NovaAula = DadosDaAula & {
  cor: CorDeAula;
  criadoEm: Date;
  descricao?: string | null;
};

export abstract class RepositorioDeAulas {
  /** Todas, inclusive as excluídas (o histórico usa), do horário mais cedo ao mais tarde. */
  abstract todas(): Promise<Aula[]>;
  abstract porId(id: string): Promise<Aula | null>;
  abstract porNome(nome: string): Promise<Aula | null>;
  abstract criar(aula: NovaAula): Promise<Aula>;
  abstract atualizar(id: string, dados: DadosDaAula): Promise<Aula>;
  abstract excluir(id: string, quando: Date): Promise<void>;
  /** Aulas ativas em que o funcionário é o professor (vínculo que impede a exclusão). */
  abstract contarDoProfessor(professorId: string): Promise<number>;
}

/** Uma aula num dia. A linha nasce na primeira reserva (ou quando a rotina materializa o dia). */
export interface Ocorrencia {
  id: string;
  aulaId: string;
  data: DataCivil;
  inicio: Date;
  professorSubstitutoId: string | null;
  /** Neste dia a aula está sem professor, mesmo que a aula tenha um. */
  semProfessor: boolean;
  presencaFechadaEm: Date | null;
}

export interface ChaveDaOcorrencia {
  aulaId: string;
  data: DataCivil;
  inicio: Date;
}

export type CamposDaOcorrencia = Partial<
  Pick<Ocorrencia, 'inicio' | 'professorSubstitutoId' | 'semProfessor' | 'presencaFechadaEm'>
>;

export abstract class RepositorioDeOcorrencias {
  /**
   * Cria a linha se faltar e a trava (`SELECT ... FOR UPDATE`) até o fim da transação: reserva,
   * cancelamento, promoção e presença da mesma ocorrência acontecem um de cada vez.
   */
  abstract travar(chave: ChaveDaOcorrencia): Promise<Ocorrencia>;
  abstract porId(id: string): Promise<Ocorrencia | null>;
  abstract obter(aulaId: string, data: DataCivil): Promise<Ocorrencia | null>;
  /** Por data, inclusive nas duas pontas. */
  abstract doPeriodo(de: DataCivil, ate: DataCivil): Promise<Ocorrencia[]>;
  /** Da aula, que ainda não começaram, da mais próxima. */
  abstract futurasDaAula(aulaId: string, agora: Date): Promise<Ocorrencia[]>;
  /** Cria as linhas que faltam. */
  abstract materializar(chaves: readonly ChaveDaOcorrencia[]): Promise<void>;
  /** Sem presença fechada e com início até `inicioAte`. */
  abstract aFechar(inicioAte: Date): Promise<Ocorrencia[]>;
  abstract atualizar(id: string, campos: CamposDaOcorrencia): Promise<void>;
  abstract contarComoSubstituto(professorId: string, apartirDe: Date): Promise<number>;
}

export type OrigemDaReserva = 'app' | 'recepcao';
export type OrigemDaPresenca = 'equipe' | 'catraca';

export interface Reserva {
  id: string;
  ocorrenciaId: string;
  alunoId: string;
  situacao: SituacaoDaReserva;
  origem: OrigemDaReserva;
  /** Ordem na fila. */
  entrouEm: Date;
  confirmarAte: Date | null;
  canceladaEm: Date | null;
  motivoDoCancelamento: MotivoDeCancelamento | null;
  /** Falta (não compareceu ou cancelou tarde). */
  faltaEm: Date | null;
  /** Bloqueio que já consumiu esta falta. */
  penalidadeId: string | null;
  presencaEm: Date | null;
  presencaOrigem: OrigemDaPresenca | null;
  /** Professor do dia quando a presença foi marcada (receita por professor, T21). */
  professorId: string | null;
  /** Lugar marcado ("Bike 12"); a reserva pelo app ainda não escolhe um. */
  posto?: string | null;
}

export type NovaReserva = Pick<
  Reserva,
  'ocorrenciaId' | 'alunoId' | 'situacao' | 'origem' | 'entrouEm' | 'posto'
>;

export type CamposDaReserva = Partial<Omit<Reserva, 'id' | 'ocorrenciaId' | 'alunoId'>>;

export type ReservaComOcorrencia = Reserva & { ocorrencia: Ocorrencia };

export abstract class RepositorioDeReservas {
  abstract porId(id: string): Promise<Reserva | null>;
  abstract daOcorrencia(ocorrenciaId: string): Promise<Reserva[]>;
  abstract dasOcorrencias(ocorrenciaIds: readonly string[]): Promise<Reserva[]>;
  abstract doAluno(alunoId: string): Promise<ReservaComOcorrencia[]>;
  /** Reservas do aluno em aulas com início entre `de` e `ate`. */
  abstract doAlunoEntre(alunoId: string, de: Date, ate: Date): Promise<ReservaComOcorrencia[]>;
  /** Presenças em aulas com início entre `de` (inclusive) e `ate` (exclusive). */
  abstract presencasEntre(de: Date, ate: Date): Promise<ReservaComOcorrencia[]>;
  /** Ocorrências com vaga chamada cujo prazo acabou. */
  abstract comConfirmacaoVencida(agora: Date): Promise<Ocorrencia[]>;
  abstract criar(reserva: NovaReserva): Promise<Reserva>;
  abstract atualizar(id: string, campos: CamposDaReserva): Promise<Reserva>;
  /** Faltas do aluno que ainda não viraram bloqueio. */
  abstract faltasPendentes(alunoId: string): Promise<string[]>;
  abstract atribuirPenalidade(ids: readonly string[], penalidadeId: string): Promise<void>;
  abstract liberarDaPenalidade(penalidadeId: string): Promise<void>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

export interface Penalidade extends Bloqueio {
  id: string;
  alunoId: string;
}

export abstract class RepositorioDePenalidades {
  abstract criar(penalidade: Omit<Penalidade, 'id'>): Promise<Penalidade>;
  /** O bloqueio que ainda vale em `agora`, o de fim mais distante. */
  abstract vigenteDoAluno(alunoId: string, agora: Date): Promise<Penalidade | null>;
  abstract doAluno(alunoId: string): Promise<Penalidade[]>;
  abstract excluir(id: string): Promise<void>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

export abstract class RepositorioDeConfiguracaoDeAulas {
  /** O padrão, quando a academia ainda não salvou. */
  abstract obter(): Promise<ConfiguracaoDeAulas>;
  abstract salvar(config: ConfiguracaoDeAulas): Promise<void>;
  /** Ponto de decisão do resumo diário: verdadeiro só para quem marcar o dia primeiro. */
  abstract marcarResumoDoDia(dia: DataCivil): Promise<boolean>;
}

export interface AlunoDaAula {
  nome: string;
  /** Contrato ativo ou em tolerância. */
  podeFrequentar: boolean;
  modalidadesDoPlano: readonly string[];
}

export abstract class AlunosDasAulas {
  abstract contexto(alunoId: string): Promise<AlunoDaAula | null>;
  abstract nomes(ids: readonly string[]): Promise<Map<string, string>>;
}

export interface ProfessorDaAula {
  id: string;
  nome: string;
}

export abstract class ProfessoresDasAulas {
  /** Funcionários ativos com o cargo de professor. */
  abstract ativos(): Promise<ProfessorDaAula[]>;
  /** Usuário do painel do funcionário, para o resumo diário; nulo sem acesso. */
  abstract usuarioDo(funcionarioId: string): Promise<string | null>;
}

/** Módulo extra `aulas` ligado na academia do contexto. */
export abstract class ModuloDasAulas {
  abstract ligado(): Promise<boolean>;
}

export interface AulaNoPeriodo {
  aulaId: string;
  nome: string;
  modalidade: ModalidadeDeAula;
  /** Pontos-base das vagas ocupadas; nulo sem aula no período. */
  ocupacaoPontosBase: number | null;
}

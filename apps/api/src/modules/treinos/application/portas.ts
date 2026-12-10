import type { DataCivil } from '../../platform/domain/relogio';
import type {
  Divisao,
  Nivel,
  OrigemDaFicha,
  SituacaoGuardada,
  TreinoDaFicha,
} from '../domain/ficha';

export interface DadosDoExercicio {
  nome: string;
  grupoMuscular: string;
  equipamento: string;
  videoUrl: string | null;
  instrucoes: string | null;
  /** Padrão de movimento (`PADROES_DE_MOVIMENTO`): base das alternativas sugeridas. */
  padrao: string | null;
  /** Alternativas escolhidas pela academia, pelo nome e na ordem. */
  alternativas: string[];
}

export interface Exercicio extends DadosDoExercicio {
  id: string;
}

export interface DadosDoModelo {
  nome: string;
  divisao: Divisao;
  diasPorSemana: number;
  treinos: TreinoDaFicha[];
}

export interface Modelo extends DadosDoModelo {
  id: string;
}

/** Campos editáveis da ficha: o que a tela salva. */
export interface DadosDaFicha {
  nome: string;
  objetivo: string;
  nivel: Nivel;
  frequenciaSemanal: number;
  divisao: Divisao;
  validaAte: DataCivil | null;
  restricoes: string | null;
  professorId: string | null;
  treinos: TreinoDaFicha[];
}

export interface Ficha extends DadosDaFicha {
  id: string;
  alunoId: string;
  situacao: SituacaoGuardada;
  origem: OrigemDaFicha;
  aprovadaPorId: string | null;
  aprovadaEm: Date | null;
  atualizadaEm: Date;
}

/** A ficha sem as restrições (dado de saúde): listas e painéis não as revelam. */
export type FichaResumida = Omit<Ficha, 'restricoes'>;

export interface NovaFicha extends DadosDaFicha {
  alunoId: string;
  situacao: SituacaoGuardada;
  origem: OrigemDaFicha;
  aprovadaPorId?: string | null;
  aprovadaEm?: Date | null;
  atualizadaEm: Date;
}

export interface CamposDeAtualizacaoDaFicha extends Partial<DadosDaFicha> {
  situacao?: SituacaoGuardada;
  origem?: OrigemDaFicha;
  aprovadaPorId?: string | null;
  aprovadaEm?: Date | null;
  atualizadaEm: Date;
}

export interface PaginaDeFichas {
  itens: FichaResumida[];
  total: number;
}

export interface ExecucaoDeTreino {
  id: string;
  alunoId: string;
  fichaId: string | null;
  exercicio: string;
  /** Nulo é peso do corpo. */
  cargaKg: number | null;
  /** Nulo até o aluno concluir o treino. */
  esforco: number | null;
  realizadoEm: Date;
  chave: string | null;
  treino: string | null;
  /** O treino do dia foi desfeito pelo aluno: a marca continua, mas o dia não conta. */
  reaberta: boolean;
  /** Exercício da ficha que este alternativo substituiu só naquele dia. */
  noLugarDe: string | null;
}

/** A carga de um exercício num dia: só a última registrada nele. */
export interface CargaDoDia {
  alunoId: string;
  exercicio: string;
  dia: DataCivil;
  /** No peso do corpo, o adicional (0: sem adicional). */
  cargaKg: number;
  pesoDoCorpo: boolean;
  registradoEm: Date;
}

export abstract class RepositorioDeCargas {
  /** Uma linha por aluno, exercício e dia; um registro mais antigo que o guardado é ignorado. */
  abstract salvarDoDia(carga: CargaDoDia): Promise<void>;
  /** Do dia mais antigo ao mais recente. */
  abstract doAluno(alunoId: string, exercicio?: string): Promise<CargaDoDia[]>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

/** Os dias em que o aluno entrou na academia (domínio acesso), para o Desempenho. */
export abstract class EntradasDoAluno {
  abstract diasComEntrada(alunoId: string): Promise<DataCivil[]>;
}

export type NovaExecucao = Omit<ExecucaoDeTreino, 'id' | 'reaberta' | 'noLugarDe'> & {
  reaberta?: boolean;
  noLugarDe?: string | null;
};

export abstract class RepositorioDeExercicios {
  abstract listar(grupoMuscular?: string): Promise<Exercicio[]>;
  abstract porId(id: string): Promise<Exercicio | null>;
  abstract porNome(nome: string): Promise<Exercicio | null>;
  abstract criar(dados: DadosDoExercicio): Promise<Exercicio>;
  abstract atualizar(id: string, dados: DadosDoExercicio): Promise<Exercicio>;
}

export abstract class RepositorioDeModelos {
  abstract listar(): Promise<Modelo[]>;
  abstract porId(id: string): Promise<Modelo | null>;
  abstract porNome(nome: string): Promise<Modelo | null>;
  abstract criar(dados: DadosDoModelo): Promise<Modelo>;
  abstract atualizar(id: string, dados: DadosDoModelo): Promise<Modelo>;
}

/** Persistência das fichas, no cliente transacional do tenant (RLS). */
export abstract class RepositorioDeFichas {
  /** Revela as restrições; a leitura vai para o log de acesso em nome de `quem`. */
  abstract porId(id: string, quem: string): Promise<Ficha | null>;
  /** Resumida: sem revelar as restrições (o aluno e a lista não precisam delas). */
  abstract resumoPorId(id: string): Promise<FichaResumida | null>;
  /** A ficha em andamento do aluno: rascunho, aguardando aprovação ou ativa (a mais recente). */
  abstract atualDoAluno(alunoId: string, quem: string): Promise<Ficha | null>;
  /** A que o aluno vê no app: ativa e dentro da validade. */
  abstract ativaDoAluno(alunoId: string, hoje: DataCivil): Promise<FichaResumida | null>;
  /** Todas as fichas ativas, aguardando aprovação ou rascunho, da validade mais próxima. */
  abstract listar(pagina: number, limite: number): Promise<PaginaDeFichas>;
  abstract aguardandoAprovacao(): Promise<FichaResumida[]>;
  /** Ativas com validade até `ate`, inclusive (inclui as já vencidas). */
  abstract ativasComValidadeAte(ate: DataCivil): Promise<FichaResumida[]>;
  abstract contarAtivas(hoje: DataCivil): Promise<number>;
  /** Alunos que têm ficha em andamento (qualquer situação, menos recusada). */
  abstract alunosComFicha(): Promise<string[]>;
  /** `alunoId → professorId` da ficha em andamento (a ativa primeiro; depois a mais recente). */
  abstract professoresDasFichas(): Promise<Map<string, string>>;
  abstract criar(dados: NovaFicha): Promise<Ficha>;
  abstract atualizar(id: string, campos: CamposDeAtualizacaoDaFicha): Promise<Ficha>;
  /** Exclusão do titular (LGPD): apaga as fichas do aluno e devolve quantas. */
  abstract excluirDoAluno(alunoId: string): Promise<number>;
  abstract doAluno(alunoId: string, quem: string): Promise<Ficha[]>;
}

export abstract class RepositorioDeExecucoes {
  abstract registrar(dados: NovaExecucao): Promise<ExecucaoDeTreino>;
  abstract porChave(alunoId: string, chave: string): Promise<ExecucaoDeTreino | null>;
  abstract definirEsforco(id: string, esforco: number): Promise<ExecucaoDeTreino>;
  /** Desfaz o treino: descarta a nota de esforço e marca como reaberta. */
  abstract reabrir(ids: readonly string[]): Promise<void>;
  /** O treino reaberto voltou a ser concluído. */
  abstract reativar(ids: readonly string[]): Promise<void>;
  abstract excluir(ids: readonly string[]): Promise<void>;
  /** Do mais antigo ao mais recente. */
  abstract doAluno(alunoId: string): Promise<ExecucaoDeTreino[]>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

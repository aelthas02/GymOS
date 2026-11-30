import type { DataCivil } from '../../platform/domain/relogio';
import type { ImagemDaArte } from '../domain/arte';
import type { DadosDoGrupo, Grupo, SituacaoDoMembro } from '../domain/grupo';
import type {
  CanalDePublicacao,
  FormatoDePublicacao,
  Publicacao,
  SituacaoDaPublicacao,
} from '../domain/publicacao';
import type { CandidatoAoPublico, Publico } from '../domain/publico';
import type { CanalDeEnvio, ConfiguracaoDoMarketing } from '../domain/regras';

// Portas do Marketing. Os repositórios rodam no contexto do tenant (RLS).

export interface Paginacao {
  limite: number;
  cursor?: string;
}

export interface Pagina<T> {
  itens: T[];
  proximoCursor: string | null;
}

// ---------- Publicações ----------

export type NovaPublicacao = Omit<Publicacao, 'id'>;
export type CamposDaPublicacao = Partial<Omit<Publicacao, 'id' | 'criadoEm' | 'criadaPor'>>;

export abstract class RepositorioDePublicacoes {
  abstract criar(publicacao: NovaPublicacao): Promise<Publicacao>;
  abstract porId(id: string): Promise<Publicacao | null>;
  /** `SELECT ... FOR UPDATE`: quem publica, aprova ou edita entra em fila. */
  abstract travar(id: string): Promise<Publicacao | null>;
  abstract atualizar(id: string, campos: CamposDaPublicacao): Promise<Publicacao>;
  abstract excluir(id: string): Promise<void>;
  /** Mais novas primeiro. */
  abstract listar(
    filtro: { situacao?: SituacaoDaPublicacao },
    paginacao: Paginacao,
  ): Promise<Pagina<Publicacao>>;
  /** Ids das agendadas que já deveriam ter saído. */
  abstract aSair(ate: Date): Promise<string[]>;
  /** Publicadas de `de` (inclusivo) a `ate` (exclusivo), da mais antiga à mais nova. */
  abstract publicadasEntre(de: Date, ate: Date): Promise<Publicacao[]>;
  /** As que saíram ou estão marcadas para sair no intervalo `[de, ate)`. */
  abstract daAgenda(de: Date, ate: Date): Promise<Publicacao[]>;
}

// ---------- Modelos de mensagem ----------

export const TIPOS_DE_MODELO = ['cobranca', 'relacionamento', 'retencao', 'vendas'] as const;
export type TipoDeModelo = (typeof TIPOS_DE_MODELO)[number];

export interface DadosDoModelo {
  nome: string;
  tipo: TipoDeModelo;
  texto: string;
  publico: Publico;
}

export interface ModeloSalvo extends DadosDoModelo {
  id: string;
  /** Envios criados a partir dele. */
  usos: number;
}

export abstract class RepositorioDeModelos {
  /** Na ordem do cadastro. */
  abstract listar(): Promise<ModeloSalvo[]>;
  abstract porId(id: string): Promise<ModeloSalvo | null>;
  abstract porNome(nome: string): Promise<ModeloSalvo | null>;
  abstract criar(dados: DadosDoModelo, quando: Date, usos?: number): Promise<ModeloSalvo>;
  abstract atualizar(id: string, dados: DadosDoModelo): Promise<ModeloSalvo>;
  abstract excluir(id: string): Promise<void>;
  abstract contarUso(id: string): Promise<void>;
}

// ---------- Envios ----------

export const SITUACOES_DO_ENVIO = ['agendado', 'enviando', 'enviado', 'cancelado'] as const;
export type SituacaoDoEnvio = (typeof SITUACOES_DO_ENVIO)[number];

export const SITUACOES_DO_DESTINATARIO = [
  'pendente',
  'enviada',
  'falha',
  'sem_consentimento',
  'limite_semanal',
  'cancelada',
] as const;
export type SituacaoDoDestinatario = (typeof SITUACOES_DO_DESTINATARIO)[number];

export const ORIGENS_DO_ENVIO = ['campanha', 'grupo', 'convite'] as const;
export type OrigemDoEnvio = (typeof ORIGENS_DO_ENVIO)[number];

export type AlvoDoEnvio =
  | { tipo: 'publico'; publico: Publico }
  | { tipo: 'grupo'; grupoId: string }
  | { tipo: 'alunos'; alunoIds: string[] };

export interface Envio {
  id: string;
  nome: string;
  origem: OrigemDoEnvio;
  modeloId: string | null;
  grupoId: string | null;
  alvo: AlvoDoEnvio;
  /** Modelo com `{variáveis}`, sem assinatura nem opção de sair (entram na hora). */
  texto: string;
  canal: CanalDeEnvio;
  situacao: SituacaoDoEnvio;
  agendadoPara: Date;
  preparadoEm: Date | null;
  concluidoEm: Date | null;
  /** Alunos do alvo que ficaram de fora por falta de aceite. */
  semConsentimento: number;
  criadoPor: string | null;
  criadoEm: Date;
}

export type NovoEnvio = Omit<Envio, 'id' | 'preparadoEm' | 'concluidoEm' | 'semConsentimento'>;
export type CamposDoEnvio = Partial<
  Pick<Envio, 'situacao' | 'agendadoPara' | 'preparadoEm' | 'concluidoEm' | 'semConsentimento'>
>;

export interface Destinatario {
  id: string;
  envioId: string;
  alunoId: string;
  situacao: SituacaoDoDestinatario;
  motivo: string | null;
  mensagemId: string | null;
  enviadaEm: Date | null;
}

export type CamposDoDestinatario = Partial<
  Pick<Destinatario, 'situacao' | 'motivo' | 'mensagemId' | 'enviadaEm'>
>;

export type ContagemDeDestinatarios = Record<SituacaoDoDestinatario, number>;

export abstract class RepositorioDeEnvios {
  abstract criar(envio: NovoEnvio): Promise<Envio>;
  abstract porId(id: string): Promise<Envio | null>;
  abstract travar(id: string): Promise<Envio | null>;
  abstract atualizar(id: string, campos: CamposDoEnvio): Promise<Envio>;
  /** Mais novos primeiro. */
  abstract listar(paginacao: Paginacao): Promise<Pagina<Envio>>;
  /** Agendados ou em andamento cuja hora chegou. */
  abstract prontos(ate: Date): Promise<string[]>;
  /** Marcados para o intervalo `[de, ate)`, sem os cancelados. */
  abstract daAgenda(de: Date, ate: Date): Promise<Envio[]>;
  /** Repetir um aluno no mesmo envio não duplica. */
  abstract adicionarDestinatarios(envioId: string, alunoIds: readonly string[]): Promise<void>;
  abstract pendentes(envioId: string): Promise<string[]>;
  abstract travarDestinatario(id: string): Promise<Destinatario | null>;
  abstract atualizarDestinatario(id: string, campos: CamposDoDestinatario): Promise<void>;
  abstract cancelarPendentes(envioId: string): Promise<void>;
  abstract contagens(envioIds: readonly string[]): Promise<Map<string, ContagemDeDestinatarios>>;
  /**
   * Trava o aluno até o fim da transação: dois envios ao mesmo tempo contam o limite semanal um
   * depois do outro.
   */
  abstract travarAluno(alunoId: string): Promise<void>;
  /** Mensagens em massa enviadas a cada aluno em `[de, ate)`. */
  abstract enviadasPorAluno(
    alunoIds: readonly string[],
    de: Date,
    ate: Date,
  ): Promise<Map<string, number>>;
  /** Mensagens enviadas em `[de, ate)` por um canal, com o id na Mensageria. */
  abstract enviadasEntre(canal: CanalDeEnvio, de: Date, ate: Date): Promise<(string | null)[]>;
  abstract doAluno(alunoId: string): Promise<Destinatario[]>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

// ---------- Grupos ----------

export interface Membro {
  alunoId: string;
  situacao: SituacaoDoMembro;
  adicionadoEm: Date;
}

export abstract class RepositorioDeGrupos {
  /** Sem os excluídos, na ordem do cadastro. */
  abstract listar(): Promise<Grupo[]>;
  abstract porId(id: string): Promise<Grupo | null>;
  abstract porNome(nome: string): Promise<Grupo | null>;
  abstract travar(id: string): Promise<Grupo | null>;
  abstract criar(dados: DadosDoGrupo, quando: Date): Promise<Grupo>;
  abstract atualizar(
    id: string,
    campos: Partial<DadosDoGrupo> & {
      ultimaMensagemEm?: Date;
      sincronizadoEm?: Date;
    },
  ): Promise<Grupo>;
  abstract excluir(id: string, quando: Date): Promise<void>;
  /** Inclusive os removidos, do mais antigo ao mais novo. */
  abstract membros(grupoId: string): Promise<Membro[]>;
  /** Membros e convidados de cada grupo. */
  abstract contarMembros(): Promise<Map<string, number>>;
  /** Cria ou devolve à situação informada. */
  abstract definirMembros(
    grupoId: string,
    alunoIds: readonly string[],
    situacao: SituacaoDoMembro,
    quando: Date,
  ): Promise<void>;
  abstract doAluno(alunoId: string): Promise<(Membro & { grupo: string })[]>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

// ---------- Contatos ----------

export interface ContatoDoMarketing {
  leadId: string;
  publicacaoId: string | null;
  canal: CanalDePublicacao | null;
  registradoEm: Date;
}

export abstract class RepositorioDeContatosDoMarketing {
  abstract registrar(contato: ContatoDoMarketing): Promise<void>;
  abstract dasPublicacoes(publicacaoIds: readonly string[]): Promise<ContatoDoMarketing[]>;
}

// ---------- Configuração ----------

export abstract class RepositorioDeConfiguracaoDoMarketing {
  /** Sem linha gravada, os padrões. */
  abstract obter(): Promise<ConfiguracaoDoMarketing>;
  abstract salvar(config: ConfiguracaoDoMarketing): Promise<void>;
}

// ---------- Redes sociais ----------

export interface ContaDaRede {
  contaId: string;
  token: string;
}

export interface PedidoDePublicacaoNaRede {
  canal: CanalDePublicacao;
  formato: FormatoDePublicacao;
  conta: ContaDaRede;
  /** URL assinada, de curta duração: a rede baixa a arte por ela. */
  imagemUrl: string;
  /** Vazia nos stories, que não têm legenda. */
  legenda: string;
}

export interface MetricasDaRede {
  alcance: number;
  cliques: number;
}

/**
 * Publicação e métricas no feed, nos stories e no status (ADR-011), com o token que a `ConexoesMeta`
 * guarda. Adapter fake determinístico e adapter da Graph API atrás de `REDES_SOCIAIS_PROVEDOR`.
 */
export abstract class RedesSociais {
  abstract publicar(pedido: PedidoDePublicacaoNaRede): Promise<{ idExterno: string }>;
  abstract metricas(pedido: {
    canal: CanalDePublicacao;
    formato: FormatoDePublicacao;
    conta: ContaDaRede;
    idExterno: string;
  }): Promise<MetricasDaRede>;
}

/** SVG da arte para PNG, com as fontes que a API leva. */
export abstract class RenderizadorDeArte {
  abstract paraPng(svg: string): Buffer;
}

// ---------- O que o Marketing lê dos outros domínios ----------

export interface AcademiaDaArte {
  nome: string;
  corDestaque: string;
  /** `null` sem logotipo ou com um que não pode ser desenhado. */
  logotipo: ImagemDaArte | null;
}

export abstract class AcademiaDoMarketing {
  abstract atual(): Promise<AcademiaDaArte>;
}

export interface OpcaoDeGrupo {
  id: string;
  nome: string;
}

export abstract class AlunosDoMarketing {
  /** Todos os alunos com o que os públicos precisam, sem dado pessoal. */
  abstract candidatos(): Promise<CandidatoAoPublico[]>;
  /** Quem faz aniversário num dos dias `MM-DD`. */
  abstract aniversariantes(diasDoAno: readonly string[]): Promise<string[]>;
  abstract nomes(ids: readonly string[]): Promise<Map<string, string>>;
  /** Alunos com contrato vigente não encerrado no plano. */
  abstract doPlano(planoId: string): Promise<string[]>;
  abstract planos(): Promise<OpcaoDeGrupo[]>;
}

export abstract class TurmasDoMarketing {
  /** Vazia com o módulo Aulas desligado. */
  abstract turmas(): Promise<OpcaoDeGrupo[]>;
  /** Quem reservou a aula entre os dias. */
  abstract alunosDaAula(aulaId: string, de: DataCivil, ate: DataCivil): Promise<string[]>;
}

export abstract class EquipeDoMarketing {
  /** Funcionários ativos: os membros do grupo da equipe. */
  abstract ativos(): Promise<{ id: string; nome: string }[]>;
}

export abstract class ModuloDoMarketing {
  abstract ligado(): Promise<boolean>;
}

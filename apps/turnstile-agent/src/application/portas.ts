import type {
  ConfiguracaoDeAcesso,
  DirecaoDeAcesso,
  PassagemLiberada,
  RegistroDeNonces,
} from '@gymos/shared-acesso';
import type { RespostaDoEnvio } from '../domain/fila';
import type {
  AlunoDaPagina,
  AlunoEmCache,
  ChavesDaAcademia,
  ComandoDoServidor,
  Dispositivo,
  ItemDaFila,
  Leitura,
  PaginaDoCache,
  RegistroDeAcesso,
  TipoDeBiometria,
} from '../domain/modelos';

// Portas do agente: os casos de uso dependem só destas interfaces; os adapters ficam em `infra/`.

// ---------- Catraca (ADR-010) ----------

export interface EstadoDoDispositivo {
  id: string;
  online: boolean;
}

export type ResultadoDoTesteDaCatraca = { ok: true } | { ok: false; erro: string };

export interface PedidoDeCadastroBiometrico {
  alunoId: string;
  nome: string;
  tipo: TipoDeBiometria;
  dispositivoId: string | null;
}

export interface PedidoDeRemocaoBiometrica {
  alunoId: string;
  /** Sem tipo e referência, apaga tudo o que o equipamento tiver do aluno. */
  tipo: TipoDeBiometria | null;
  referencia: string | null;
  dispositivoId: string | null;
}

/**
 * O equipamento da academia (catraca e leitores). Cada fabricante é um adapter. O template de face ou
 * digital fica no equipamento: esta porta nem tem onde devolvê-lo, só a referência do cadastro.
 */
export interface Catraca {
  iniciar(aoLer: (leitura: Leitura) => Promise<void>): Promise<void>;
  parar(): Promise<void>;
  /** Os equipamentos que o servidor diz que este agente controla. */
  configurar(dispositivos: readonly Dispositivo[]): void;
  estados(): Promise<EstadoDoDispositivo[]>;
  liberar(dispositivoId: string | null, direcao: DirecaoDeAcesso, mensagem: string): Promise<void>;
  negar(dispositivoId: string | null, mensagem: string): Promise<void>;
  /** Sem dispositivo, testa o conjunto (Passo 4). */
  testar(dispositivoId: string | null): Promise<ResultadoDoTesteDaCatraca>;
  cadastrarBiometria(pedido: PedidoDeCadastroBiometrico): Promise<{ referencia: string }>;
  removerBiometria(pedido: PedidoDeRemocaoBiometrica): Promise<void>;
}

// ---------- Armazém local ----------

export interface SituacaoDoArmazem {
  versaoDoCache: number;
  alunos: number;
  naFila: number;
  recusados: number;
  ultimaCargaCompleta: Date | null;
  credencialRecusada: boolean;
}

export interface CargaCompleta {
  academia: ChavesDaAcademia;
  versao: number;
  regras: ConfiguracaoDeAcesso;
  alunos: readonly AlunoDaPagina[];
  feitaEm: Date;
}

/**
 * Cache, histórico, nonces e fila em disco. É síncrono de propósito: ler os fatos, decidir e gravar
 * acontece numa só transação, sem outra leitura entrando no meio.
 */
export interface Armazem {
  /** Tudo ou nada; o corpo não pode ser assíncrono. */
  transacao<T>(corpo: () => T): T;

  academia(): ChavesDaAcademia | null;
  /** Atualiza as chaves do QR; ignorado se forem de outra academia (isso é com a carga completa). */
  guardarChaves(academia: ChavesDaAcademia): void;
  regras(): ConfiguracaoDeAcesso | null;
  aluno(alunoId: string): AlunoEmCache | null;
  alunos(limite: number): AlunoEmCache[];
  versaoDoCache(): number;
  ultimaCargaCompleta(): Date | null;
  /** Substitui o cache; devolve os alunos que saíram dele. */
  aplicarCargaCompleta(carga: CargaCompleta): string[];
  /** Aplica uma página incremental; devolve os alunos que saíram do cache. */
  aplicarPagina(pagina: PaginaDoCache): string[];
  /** Novo pareamento: apaga o cache e a identidade da academia (a fila e os nonces ficam). */
  esquecerAcademia(): void;

  dispositivos(): Dispositivo[];
  guardarDispositivos(dispositivos: readonly Dispositivo[]): void;

  passagens(alunoId: string): PassagemLiberada[];
  registrarPassagem(registro: RegistroDeAcesso & { alunoId: string }): void;
  desfazerPassagem(idDeOrigem: string): void;
  nonces: RegistroDeNonces;
  limparAntigos(agora: Date): void;

  enfileirar(item: ItemDaFila): void;
  /** Os mais antigos primeiro, só os da academia pedida. */
  pendentes(tenantId: string, limite: number): ItemDaFila[];
  confirmarEnvio(idsDeOrigem: readonly string[]): void;
  /** A API recusou o acesso: fica guardado, fora da fila, até a próxima partida do agente. */
  recusar(idDeOrigem: string, motivo: string): void;
  devolverRecusadosAFila(): number;

  desvioDoRelogio(): number;
  guardarDesvioDoRelogio(milissegundos: number): void;
  credencialRecusada(): boolean;
  marcarCredencialRecusada(recusada: boolean): void;

  situacao(): SituacaoDoArmazem;
}

// ---------- API do servidor (T23b) ----------

/** `status` nulo: sem conexão, tempo esgotado ou resposta ilegível. */
export class ErroDaApi extends Error {
  constructor(
    readonly status: number | null,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroDaApi';
  }
}

export interface RespostaDoBatimento {
  recebidoEm: Date;
  versaoDoCache: number;
  comandos: readonly ComandoDoServidor[];
}

export interface RespostaAoComando {
  ok: boolean;
  erro?: string | null;
  referencia?: string | null;
  /** Alunos no cache depois da carga completa pedida pelo painel (`sincronizar_alunos`). */
  alunos?: number | null;
}

export interface ServidorDoAgente {
  batimento(entrada: {
    versao: string;
    dispositivos: readonly EstadoDoDispositivo[];
  }): Promise<RespostaDoBatimento>;
  /** Sem `desde` é a carga completa. */
  alunosAutorizados(desde: number | null): Promise<PaginaDoCache>;
  chavesPublicas(): Promise<ChavesDaAcademia>;
  dispositivos(): Promise<Dispositivo[]>;
  enviarAcessos(
    registros: readonly RegistroDeAcesso[],
    unidadeId: string | null,
  ): Promise<RespostaDoEnvio>;
  responderComando(comandoId: string, resposta: RespostaAoComando): Promise<void>;
}

export interface TrocaDeCodigo {
  trocarCodigo(dados: {
    codigo: string;
    nome: string;
    versao: string;
  }): Promise<{ agenteId: string; credencial: string }>;
}

// ---------- Credencial ----------

export interface Identidade {
  /** A credencial só é enviada a este endereço. */
  apiUrl: string;
  /** Cabeçalho `x-tenant`, só em desenvolvimento; em produção o tenant é o do endereço. */
  tenant: string | null;
  agenteId: string;
  credencial: string;
}

/** A credencial guardada com a proteção do sistema operacional. */
export interface CofreDeCredencial {
  /** Falha antes de gastar o código de pareamento se a proteção do sistema não funcionar. */
  conferir(): Promise<void>;
  ler(): Promise<Identidade | null>;
  gravar(identidade: Identidade): Promise<void>;
}

// ---------- Relógio e log ----------

export interface Relogio {
  /** O relógio do computador, corrigido pelo do servidor. */
  agora(): Date;
  /** O relógio do computador, sem correção. */
  local(): Date;
}

export interface Diario {
  info(mensagem: string, dados?: Record<string, unknown>): void;
  aviso(mensagem: string, dados?: Record<string, unknown>): void;
  erro(mensagem: string, dados?: Record<string, unknown>): void;
}

export const textoDoErro = (erro: unknown): string =>
  erro instanceof Error ? erro.message : String(erro);

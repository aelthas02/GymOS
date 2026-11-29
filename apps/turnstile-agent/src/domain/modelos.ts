import type {
  ConfiguracaoDeAcesso,
  DirecaoDeAcesso,
  MotivoDeNegacao,
  ResultadoDeAcesso,
  SituacaoDoContratoParaAcesso,
} from '@gymos/shared-acesso';

// O que o agente guarda e troca com a API (contrato do T23b). Sem I/O.

/** Os fatos de um aluno no cache de autorização; as regras são aplicadas na hora da leitura. */
export interface AlunoEmCache {
  alunoId: string;
  nome: string | null;
  contrato: SituacaoDoContratoParaAcesso;
  diasDeAtraso: number;
  planoNome: string | null;
  modalidadesDoPlano: readonly string[];
  acessosPorSemana: number | null;
}

export type AlunoDaPagina = AlunoEmCache & {
  /** O aluno deixou de existir: sai do cache. */
  removido: boolean;
};

export interface PaginaDoCache {
  versao: number;
  maisPaginas: boolean;
  regras: ConfiguracaoDeAcesso;
  alunos: readonly AlunoDaPagina[];
}

export interface ChavesDaAcademia {
  tenantId: string;
  /** `kid` → chave pública Ed25519 (SPKI DER em base64). */
  chaves: Readonly<Record<string, string>>;
}

export interface Dispositivo {
  id: string;
  nome: string;
  tipo: string;
  local: string;
  metodos: readonly string[];
  unidadeId: string | null;
}

interface PontoDeLeitura {
  dispositivoId: string | null;
  direcao: DirecaoDeAcesso;
  /** Modalidade do ponto de acesso (ex.: `Lutas`); ausente é a entrada geral. */
  modalidade?: string | null;
}

/**
 * O que o equipamento leu. Em face e digital quem identifica a pessoa é o próprio equipamento (o
 * template não chega ao agente): vem o aluno cadastrado nele, ou nulo se não reconheceu.
 */
export type Leitura =
  | (PontoDeLeitura & { metodo: 'facial' | 'biometria'; alunoId: string | null })
  | (PontoDeLeitura & { metodo: 'qr_code'; token: string });

/** Um acesso guardado para envio; os campos são os do `RegistroOfflineDto` da API. */
export interface RegistroDeAcesso {
  idDeOrigem: string;
  alunoId: string | null;
  metodo: Leitura['metodo'];
  direcao: DirecaoDeAcesso;
  resultado: ResultadoDeAcesso;
  motivo: MotivoDeNegacao | null;
  modalidade: string | null;
  dispositivoId: string | null;
  /** ISO 8601, no relógio corrigido pelo do servidor. */
  registradoEm: string;
  /** Só na primeira apresentação do QR neste agente: a API o marca como usado. */
  qrNonce: string | null;
}

export interface ItemDaFila {
  /** Academia em que o acesso aconteceu: a fila nunca é enviada a outra. */
  tenantId: string;
  unidadeId: string | null;
  registro: RegistroDeAcesso;
}

export type TipoDeBiometria = 'facial' | 'biometria';

export interface ComandoDoServidor {
  id: string;
  tipo: string;
  dispositivoId: string | null;
  dados: Readonly<Record<string, unknown>>;
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * A API só aceita UUID v4. Um id fora do formato vindo do equipamento faria o lote inteiro ser
 * recusado, então vira nulo.
 */
export const uuidOuNulo = (valor: string | null | undefined): string | null =>
  typeof valor === 'string' && UUID_V4.test(valor) ? valor : null;

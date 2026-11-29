import { createHash, createPublicKey, verify } from 'node:crypto';

// Atualização assinada (T24b). O CI assina o manifesto (Ed25519) e o manifesto traz o SHA-256 do
// executável: sem a assinatura da chave embutida, nenhum byte baixado é executado.

export const PRODUTO = 'gymos-agente-da-catraca';
export const PLATAFORMA = 'win32-x64';
export const TAMANHO_MAXIMO_DO_PACOTE = 300 * 1024 * 1024;

export interface PacoteAssinado {
  /** O texto exato que foi assinado (JSON do `Manifesto`). */
  manifesto: string;
  /** Ed25519 sobre os bytes UTF-8 de `manifesto`, em base64. */
  assinatura: string;
}

export interface Manifesto {
  produto: string;
  plataforma: string;
  versao: string;
  tamanho: number;
  sha256: string;
}

export class PacoteRecusado extends Error {
  constructor(motivo: string) {
    super(`Pacote de atualização recusado: ${motivo}.`);
    this.name = 'PacoteRecusado';
  }
}

const VERSAO = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/;

function partesDaVersao(versao: string): number[] {
  const achado = VERSAO.exec(versao);
  if (!achado) {
    throw new PacoteRecusado(`versão inválida "${String(versao).slice(0, 40)}"`);
  }
  return achado.slice(1).map(Number);
}

/** Positivo se `a` é mais nova que `b`. */
export function compararVersoes(a: string, b: string): number {
  const x = partesDaVersao(a);
  const y = partesDaVersao(b);
  return x[0]! - y[0]! || x[1]! - y[1]! || x[2]! - y[2]!;
}

/** Confere a assinatura e só então lê o manifesto. Sem chave pública, tudo é recusado. */
export function conferirAssinatura(entrada: unknown, chavePublica: string | null): Manifesto {
  if (!chavePublica) {
    throw new PacoteRecusado('este agente não tem chave de atualização embutida');
  }
  const { manifesto, assinatura } = (entrada ?? {}) as Partial<PacoteAssinado>;
  if (typeof manifesto !== 'string' || typeof assinatura !== 'string' || !assinatura) {
    throw new PacoteRecusado('sem assinatura');
  }
  const chave = createPublicKey(chavePublica);
  if (
    chave.asymmetricKeyType !== 'ed25519' ||
    !verify(null, Buffer.from(manifesto, 'utf8'), chave, Buffer.from(assinatura, 'base64'))
  ) {
    throw new PacoteRecusado('a assinatura não confere');
  }
  const lido = JSON.parse(manifesto) as Manifesto;
  if (lido.produto !== PRODUTO || lido.plataforma !== PLATAFORMA) {
    throw new PacoteRecusado('é de outro produto ou plataforma');
  }
  partesDaVersao(lido.versao);
  if (
    !Number.isInteger(lido.tamanho) ||
    lido.tamanho <= 0 ||
    lido.tamanho > TAMANHO_MAXIMO_DO_PACOTE ||
    !/^[0-9a-f]{64}$/.test(lido.sha256)
  ) {
    throw new PacoteRecusado('o manifesto está incompleto');
  }
  return lido;
}

export function conferirConteudo(manifesto: Manifesto, conteudo: Uint8Array): void {
  if (
    conteudo.byteLength !== manifesto.tamanho ||
    createHash('sha256').update(conteudo).digest('hex') !== manifesto.sha256
  ) {
    throw new PacoteRecusado('o arquivo não é o que foi assinado');
  }
}

// Proteção dos segredos do agente: o que pode sair para o log e para onde a credencial pode ir.

/** Credencial do agente (`ga1.…`) e token de QR (`gq1.…`) nunca vão para o log. */
export const mascararSegredos = (texto: string): string =>
  texto.replace(/\b(ga1|gq1)\.[A-Za-z0-9_.-]+/g, '$1.[oculto]');

const ehLocal = (host: string): boolean =>
  host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost');

/**
 * A credencial segue em todo pedido: HTTP sem TLS só no próprio computador (desenvolvimento).
 * Devolve o endereço sem barra no fim.
 */
export function validarUrlDaApi(texto: string): string {
  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    throw new RangeError(`Endereço da API inválido: ${texto}`);
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ehLocal(url.hostname))) {
    throw new RangeError('O endereço da API precisa ser https (http só em localhost).');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new RangeError('O endereço da API não leva usuário, consulta nem fragmento.');
  }
  return url.toString().replace(/\/+$/, '');
}

/** `4f7-92k` → `4F792K`; `null` se não tem o formato de um código (o servidor é quem decide). */
export function normalizarCodigoDigitado(texto: string): string | null {
  const codigo = texto.replace(/[\s-]/g, '').toUpperCase();
  return /^[A-Z0-9]{6}$/.test(codigo) ? codigo : null;
}

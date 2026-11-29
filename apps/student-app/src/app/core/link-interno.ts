/**
 * Caminho dentro do app: uma barra no começo, sem `//` (outro host) nem barra invertida. É a mesma
 * regra do aviso na API (T13e) e do service worker (`public/sw.js`).
 */
export function ehLinkInterno(link: unknown): link is string {
  return typeof link === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(link);
}

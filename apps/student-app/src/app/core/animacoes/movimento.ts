export const SUAVE = 'cubic-bezier(0.22, 0.61, 0.36, 1)';

/** Também vale onde não há `matchMedia` (testes): sem ele não se anima. */
export function semMovimento(): boolean {
  return typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

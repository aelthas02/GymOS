/** Os itens por chave, na ordem em que aparecem. */
export function agruparPor<T, K>(itens: readonly T[], chave: (item: T) => K): Map<K, T[]> {
  const grupos = new Map<K, T[]>();
  for (const item of itens) {
    const grupo = grupos.get(chave(item));
    if (grupo) {
      grupo.push(item);
    } else {
      grupos.set(chave(item), [item]);
    }
  }
  return grupos;
}

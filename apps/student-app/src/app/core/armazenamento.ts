/**
 * `localStorage` que não derruba o app: aba anônima, armazenamento bloqueado ou cheio devolvem
 * `null`. Só guarda o que pode se perder ou que não é sensível.
 */
export const armazenamento = {
  ler<T>(chave: string): T | null {
    try {
      const texto = localStorage.getItem(chave);
      return texto === null ? null : (JSON.parse(texto) as T);
    } catch {
      return null;
    }
  },
  gravar(chave: string, valor: unknown): void {
    try {
      localStorage.setItem(chave, JSON.stringify(valor));
    } catch {
      // sem armazenamento: o app segue, só não lembra
    }
  },
  apagar(chave: string): void {
    try {
      localStorage.removeItem(chave);
    } catch {
      // idem
    }
  },
};

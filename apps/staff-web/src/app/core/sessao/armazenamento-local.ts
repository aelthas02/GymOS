/**
 * `localStorage` que não derruba o painel (aba anônima, armazenamento bloqueado ou cheio). Só para
 * o que não é sensível: hoje, o id da última academia escolhida no login único.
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
      // sem armazenamento: o painel segue, só não lembra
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

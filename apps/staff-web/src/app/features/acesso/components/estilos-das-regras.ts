/** Linhas "regra: valor" de `AcessoCatraca.html` e os campos que as substituem na edição. */
export const ESTILOS_DAS_REGRAS = `
  :host {
    display: block;
  }
  h2 {
    margin-bottom: 12px;
  }
  .regra {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    margin-bottom: 12px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--divider);
    font-size: 14px;
  }
  .valor {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: var(--font-weight-bold) 14px var(--font);
    cursor: pointer;
  }
  .valor:hover {
    text-decoration: underline;
  }
  .edicao {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  input {
    box-sizing: border-box;
    height: 36px;
    padding: 0 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--surface);
    color: var(--ink);
    font: var(--font-weight-regular) 14px var(--font);
  }
  input[type='number'] {
    width: 72px;
  }
  input[aria-invalid='true'] {
    border-color: var(--badge-late-fg);
  }
  input:focus-visible,
  .valor:focus-visible {
    outline: 2px solid var(--accent-text);
    outline-offset: 2px;
  }
  .dica {
    flex-basis: 100%;
    margin: 0;
    color: var(--muted);
    font-size: 12px;
  }
  .erro {
    flex-basis: 100%;
    margin: 0;
    color: var(--badge-late-fg);
    font-size: 12px;
    font-weight: var(--font-weight-semibold);
  }
  .salvar {
    margin-top: 14px;
  }
`;

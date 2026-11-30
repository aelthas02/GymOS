/** Cartão e cabeçalho de cartão de Relatorios.html. */
export const ESTILOS_DO_CARTAO = `
  .cartao {
    box-sizing: border-box;
    min-width: 0;
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
    background: var(--surface);
  }
  .cartao__topo {
    margin-bottom: 12px;
  }
  .cartao h2 {
    margin: 0;
    font-size: 16px;
    font-weight: var(--font-weight-bold);
  }
  .cartao__sub {
    margin: 3px 0 0;
    font-size: 13px;
    color: var(--muted);
  }
`;

export const ESTILOS_DO_BOTAO = `
  .botao {
    min-height: 40px;
    padding: 0 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--surface);
    color: var(--ink);
    font: var(--font-weight-semibold) 13px var(--font);
    cursor: pointer;
  }
  .botao:disabled {
    cursor: progress;
    opacity: 0.55;
  }
  .botao--alto {
    height: 44px;
  }
  .botao--tinta {
    border-color: var(--ink);
    background: var(--ink);
    color: var(--on-ink);
  }
  .botao--acento {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--accent-contrast);
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: var(--font-weight-semibold) 13px var(--font);
    text-decoration: underline;
    cursor: pointer;
  }
  .botao:focus-visible,
  .link:focus-visible {
    outline: 2px solid var(--accent-text);
    outline-offset: 2px;
  }
`;

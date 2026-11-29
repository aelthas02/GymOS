/** Campos e textos de `Configuracoes.html`, repetidos pelos blocos. */
export const ESTILOS_DOS_CAMPOS = `
  .campos {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  .campos > ui-field {
    flex: 1 1 190px;
  }
  .campo {
    box-sizing: border-box;
    width: 100%;
    height: 44px;
    padding: 0 12px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--surface);
    color: var(--ink);
    font: var(--font-weight-regular) 14px var(--font);
  }
  .campo:focus-visible {
    outline: 2px solid var(--accent-text);
    outline-offset: 2px;
  }
  .campo[aria-invalid='true'] {
    border-color: var(--badge-late-fg);
  }
  .campo[readonly],
  .campo:disabled {
    background: color-mix(in srgb, var(--page) 70%, var(--divider));
  }
  .texto {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.5;
  }
  .rotulo {
    margin-bottom: 8px;
    font-size: 13px;
    font-weight: var(--font-weight-semibold);
  }
  :host ::ng-deep ui-select select {
    padding-left: 12px;
    border-radius: var(--radius-control);
  }
  .acoes {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
`;

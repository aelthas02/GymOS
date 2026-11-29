/** Blocos repetidos pelas telas da Saúde (mesmas medidas dos HTML de referência). */
export const ESTILOS_DA_SAUDE = `
  :host {
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  /* Janelas e tutorial não ocupam lugar no fluxo (o gap do host não abre vazio ao fim da tela). */
  ui-modal,
  ui-tutorial-overlay {
    display: contents;
  }
  .cartao {
    box-sizing: border-box;
    min-width: 0;
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
    background: var(--surface);
  }
  .titulo {
    margin: 0;
    font-size: 16px;
    font-weight: var(--font-weight-bold);
  }
  .subtitulo {
    margin: 3px 0 0;
    color: var(--muted);
    font-size: 13px;
  }
  .erro {
    margin: 0;
    color: var(--badge-late-fg);
    font-size: 13px;
  }
  /* O ui-button tem 1 px de borda transparente onde o protótipo não tem borda. */
  :host ::ng-deep ui-page-header ui-button button {
    min-height: 44px;
    padding: 0 15px;
  }
  :host ::ng-deep ui-page-header ui-button button.ui-button--outline {
    padding: 0 16px;
  }
`;

/** Campos de texto e seletores (altura de 44 px e raio de 10 px). */
export const ESTILOS_DOS_CONTROLES = `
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
  .campo[readonly] {
    background: color-mix(in srgb, var(--divider) 35%, var(--page));
  }
  :host ::ng-deep ui-select {
    min-width: 0;
  }
  :host ::ng-deep ui-select select {
    padding-left: 12px;
    border-radius: var(--radius-control);
  }
`;

/** A chave do protótipo (42 × 24, acento com o botão em tinta). */
export const ESTILOS_DA_CHAVE = `
  :host ::ng-deep ui-toggle {
    flex: none;
  }
  :host ::ng-deep ui-toggle button {
    min-height: 24px;
    gap: 0;
  }
  :host ::ng-deep ui-toggle .ui-toggle__track {
    width: 42px;
    height: 24px;
  }
  :host ::ng-deep ui-toggle .ui-toggle__thumb {
    width: 18px;
    height: 18px;
    background: var(--ink);
  }
  /* A classe repetida passa a especificidade das regras do próprio ui-toggle. */
  :host ::ng-deep ui-toggle button .ui-toggle__track.ui-toggle__track {
    background: color-mix(in srgb, var(--muted) 27%, var(--surface));
  }
  :host ::ng-deep ui-toggle button[aria-checked='true'] .ui-toggle__track.ui-toggle__track {
    background: var(--accent);
  }
`;

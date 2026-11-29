/** Blocos e controles repetidos pelas quatro telas da Loja. */
export const ESTILOS_DA_LOJA = `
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
  .lista {
    min-width: 0;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
    background: var(--surface);
  }
  .lista__topo {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 18px 20px 8px;
  }
  :host ::ng-deep .lista ui-table {
    --ui-table-gap: 10px;
    border: 0;
    border-radius: 0;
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
  .item {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .item__quadro {
    display: block;
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    object-fit: cover;
  }
  .item__detalhe {
    color: var(--muted);
    font-size: 12px;
  }
  /* O ui-button tem 1 px de borda transparente onde o protótipo não tem borda. */
  :host ::ng-deep ui-page-header ui-button button {
    min-height: 44px;
    padding: 0 15px;
  }
  :host ::ng-deep ui-page-header ui-button button.ui-button--outline {
    padding: 0 16px;
  }
  :host ::ng-deep .lista ui-button button {
    min-height: 34px;
    padding: 0 12px;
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
  .campo[aria-invalid='true'] {
    border-color: var(--badge-late-fg);
  }
  :host ::ng-deep ui-select {
    min-width: 0;
  }
  :host ::ng-deep ui-select select {
    padding-left: 12px;
    border-radius: var(--radius-control);
  }
`;

/** O painel de cadastro à direita das listas. */
export const ESTILOS_DO_FORMULARIO = `
  :host {
    /* Com o teclado aberto, o último campo ainda consegue rolar até o centro. */
    padding-bottom: var(--teclado-altura, 0px);
  }
  .colunas {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
    align-items: flex-start;
  }
  .formulario {
    border-color: var(--accent);
  }
  .formulario .titulo {
    margin-bottom: 12px;
  }
  .campos {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .linha-de-campos {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  .rotulado {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  .rotulado > label,
  .rotulo {
    font-size: 13px;
    font-weight: var(--font-weight-semibold);
  }
  /* Nas referências o seletor é uma caixa de 44 px mais a borda. */
  :host ::ng-deep .formulario ui-select select {
    height: 46px;
  }
  .chave {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
  }
  .botoes {
    display: flex;
    gap: 10px;
  }
  .botoes ui-button:first-child {
    flex: 1;
  }
  :host ::ng-deep .botoes ui-button:first-child button {
    flex: 1;
  }
  :host ::ng-deep .botoes ui-button button {
    min-height: 44px;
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

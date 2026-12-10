/** Blocos e controles repetidos pelas cinco telas do Marketing. */
export const ESTILOS_DO_MARKETING = `
  :host {
    display: flex;
    flex-direction: column;
    gap: 24px;
    /* Com o teclado aberto, o último campo ainda consegue rolar até o centro. */
    padding-bottom: var(--teclado-altura, 0px);
  }
  ui-tutorial-overlay,
  app-janela-de-agendamento,
  ui-modal {
    display: contents;
  }
  .colunas {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
    align-items: flex-start;
  }
  .coluna {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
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
    padding: 18px 20px 8px;
  }
  :host ::ng-deep .lista ui-table {
    --ui-table-gap: 10px;
    border: 0;
    border-radius: 0;
  }
  :host ::ng-deep .lista ui-button button {
    min-height: 34px;
    padding: 0 12px;
  }
  .titulo {
    margin: 0 0 12px;
    font-size: 16px;
    font-weight: var(--font-weight-bold);
  }
  .titulo--com-subtitulo {
    margin: 0;
  }
  .subtitulo {
    margin: 3px 0 6px;
    color: var(--muted);
    font-size: 13px;
  }
  .nota {
    margin: 12px 0 0;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.5;
  }
  .erro {
    margin: 0;
    color: var(--badge-late-fg);
    font-size: 13px;
  }
  .campos {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .linha-de-campos,
  .botoes {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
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
  textarea.campo {
    height: auto;
    min-height: 110px;
    padding: 12px;
    line-height: 1.6;
    resize: vertical;
  }
  .campo:focus-visible {
    outline: 2px solid var(--accent-text);
    outline-offset: 2px;
  }
  :host ::ng-deep ui-select {
    min-width: 0;
  }
  :host ::ng-deep ui-select select {
    height: 46px;
    padding-left: 12px;
    border-radius: var(--radius-control);
  }
  .chave {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
  }
`;

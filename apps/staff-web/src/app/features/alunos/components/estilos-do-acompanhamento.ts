/** Janelas do Acompanhamento (meta e PDF): formulário em coluna, campos de 44 px e mensagens. */
export const ESTILOS_DAS_JANELAS_DO_ACOMPANHAMENTO = `
  /* Fechada, a janela não ocupa lugar no fluxo da página. */
  :host,
  ui-modal {
    display: contents;
  }
  /* No iOS o teclado cobre a janela fixa: o fundo reserva a altura dele e o painel rola por dentro. */
  :host ::ng-deep .ui-modal__backdrop.ui-modal__backdrop {
    padding-bottom: calc(16px + var(--teclado-altura, 0px));
  }
  .campos {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .dupla {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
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
  .campo--texto {
    height: auto;
    min-height: 44px;
    padding: 10px 12px;
    resize: vertical;
    line-height: 1.4;
  }
  :host ::ng-deep ui-select {
    min-width: 0;
  }
  :host ::ng-deep ui-select select {
    padding-left: 12px;
    border-radius: var(--radius-control);
  }
  .nota {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.4;
  }
  .erro {
    margin: 0;
    color: var(--badge-late-fg);
    font-size: 13px;
  }
`;

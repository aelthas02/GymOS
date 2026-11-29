/** Os formulários das janelas da Recepção (check-in, nova data e pagamento). */
export const ESTILOS_DO_FORMULARIO = `
  form {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .campo {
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
  .falha {
    margin: 0;
    color: var(--badge-late-fg);
    font-size: 13px;
  }
  .acoes {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
  }
`;

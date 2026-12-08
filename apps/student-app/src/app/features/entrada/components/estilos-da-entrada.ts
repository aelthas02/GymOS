/** Estilos dos formulários de entrada (`AlunoLogin.html`): campos, botões, link, aviso e rodapé. */
export const ESTILOS_DA_ENTRADA = `
  :host {
    display: flex;
    flex-direction: column;
  }
  app-layout-de-entrada {
    flex: 1;
    min-height: 0;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .entrada__campo {
    width: 100%;
    height: 52px;
    padding: 0 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--surface);
    color: var(--ink);
    /* 16 px: o Safari do iPhone dá zoom ao focar um campo com letra menor. */
    font: var(--font-weight-regular) 16px var(--font);
  }
  .entrada__campo[aria-invalid='true'] {
    border-color: var(--badge-late-fg);
  }
  .entrada__senha {
    position: relative;
  }
  .entrada__senha:has(.entrada__mostrar) input {
    padding-right: 84px;
  }
  .entrada__mostrar {
    position: absolute;
    top: 4px;
    right: 4px;
    min-width: 72px;
    height: 44px;
    border: 0;
    background: none;
    color: var(--muted);
    font: var(--font-weight-semibold) 13px var(--font);
    cursor: pointer;
  }
  .entrada__botao,
  .entrada__secundario {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    border-radius: var(--radius-control);
    font: var(--font-weight-bold) 14px var(--font);
    text-decoration: none;
    cursor: pointer;
  }
  .entrada__botao {
    height: 52px;
    background: var(--accent);
    color: var(--accent-contrast);
    font-size: 16px;
  }
  .entrada__botao:disabled {
    cursor: wait;
    opacity: 0.6;
  }
  .entrada__secundario {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink);
  }
  .entrada__link {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    color: var(--ink);
    font-size: 14px;
    font-weight: var(--font-weight-semibold);
    text-align: center;
    text-decoration: underline;
  }
  .entrada__campo:focus-visible,
  .entrada__botao:focus-visible,
  .entrada__secundario:focus-visible,
  .entrada__link:focus-visible,
  .entrada__mostrar:focus-visible {
    outline: 2px solid var(--accent-text);
    outline-offset: 2px;
  }
  .entrada__aviso {
    padding: 12px 16px;
    border: 1px solid var(--state-error-border);
    border-radius: var(--radius-control);
    background: var(--badge-late-bg);
    color: var(--badge-late-fg);
    font-size: 13px;
    line-height: 1.5;
  }
  .entrada__aviso--ok {
    border-color: var(--border);
    background: var(--badge-ok-bg);
    color: var(--badge-ok-fg);
  }
  .entrada__rodape {
    color: var(--muted);
    font-size: 13px;
    text-align: center;
  }
`;

/** Peças que as três abas repetem: cartão, título de cartão e o esqueleto de carregamento. */
export const ESTILOS_DO_CARTAO = `
  .cartao {
    box-sizing: border-box;
    min-width: 0;
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
    background: var(--surface);
  }
  .cartao--tabela {
    padding: 0;
    overflow: hidden;
  }
  .cartao__topo {
    padding: 18px 20px 8px;
  }
  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: var(--font-weight-bold);
  }
  .cartao__subtitulo {
    margin: 3px 0 0;
    color: var(--muted);
    font-size: 13px;
  }
  .espera {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
`;

/** Layout comum das três páginas. */
export const ESTILOS_DA_PAGINA = `
  :host {
    display: flex;
    flex-direction: column;
    gap: 24px;
  }
  ui-modal,
  ui-tutorial-overlay {
    display: contents;
  }
  .linha {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
    align-items: flex-start;
  }
  ui-table {
    /* A tabela mora dentro do cartão: sem borda própria. */
    --ui-table-gap: 10px;
    border: 0;
    border-radius: 0;
  }
  /* O texto só para leitor de tela dentro do botão não pode escapar da rolagem da tabela. */
  ui-table ui-button {
    position: relative;
  }
  .aluno {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
`;

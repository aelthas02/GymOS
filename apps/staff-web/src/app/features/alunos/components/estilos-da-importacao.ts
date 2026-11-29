/** Grade, cabeçalho e rodapé das etapas de "Importar alunos" (`Importar.html`). */
export const ESTILOS_DA_IMPORTACAO = `
  .importar__cabeca {
    padding: 20px;
  }
  .importar__arquivo {
    font-size: 13px;
    font-weight: var(--font-weight-semibold);
    color: var(--muted);
  }
  h2.importar__subtitulo {
    margin: 4px 0 0;
    font-size: 20px;
    font-weight: var(--font-weight-bold);
  }
  .importar__rolagem {
    overflow-x: auto;
  }
  .importar__grade {
    min-width: 640px;
  }
  .importar__linha {
    display: grid;
    grid-template-columns: minmax(150px, 1fr) minmax(160px, 1fr) minmax(170px, 1fr) 100px;
    gap: 10px;
    align-items: center;
    padding: 11px 16px;
    border-top: 1px solid var(--divider);
    font-size: 14px;
  }
  .importar__linha--titulo {
    padding: 10px 16px;
    border-top: 0;
    color: var(--muted);
    font-size: 12px;
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.8px;
    text-transform: uppercase;
  }
  .importar__rodape {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 16px 20px;
    border-top: 1px solid var(--divider);
  }
  .importar__acoes {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: space-between;
  }
`;

/**
 * Cabeçalho dos cartões das telas de configurações (Aulas, Loja e Saúde): o título do bloco é maior
 * e mais pesado que as linhas de opção, e o subtítulo fecha o cabeçalho antes da primeira linha.
 */
export const ESTILOS_DO_CABECALHO_DAS_REGRAS = `
  .cartao > .titulo {
    font-size: 18px;
    font-weight: var(--font-weight-bold);
    line-height: 1.3;
    letter-spacing: -0.01em;
  }
  .cartao > .subtitulo {
    margin: 4px 0 0;
    padding-bottom: 14px;
  }
  .cartao > .subtitulo + .linha {
    border-top-color: var(--border);
  }
`;

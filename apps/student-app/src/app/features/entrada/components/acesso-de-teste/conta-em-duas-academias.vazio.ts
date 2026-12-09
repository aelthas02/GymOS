// TEMPORÁRIO (docs/acesso-de-teste.md): nos builds de produção e staging substitui o
// conta-em-duas-academias.ts (fileReplacements), para a credencial do seed não ir no pacote.

export interface ContaDeTeste {
  identificador: string;
  senha: string;
}

export const CONTA_EM_DUAS_ACADEMIAS: ContaDeTeste | null = null;

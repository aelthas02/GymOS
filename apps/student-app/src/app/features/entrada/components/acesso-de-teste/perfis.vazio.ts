// TEMPORÁRIO (docs/acesso-de-teste.md): nos builds de produção e staging substitui o perfis.ts
// (fileReplacements), para nenhuma credencial do seed ir no pacote.
export const SENHA_DO_SEED = '';

export interface PerfilDeTeste {
  rotulo: string;
  identificador: string;
}

export const PERFIS: readonly PerfilDeTeste[] = [];

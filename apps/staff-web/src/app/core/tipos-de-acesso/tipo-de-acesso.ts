import type { Schemas } from '@gymos/api-contracts';

/** Chave do tipo padrão que não entra no painel (o funcionário fica só no cadastro). */
export const CHAVE_SEM_ACESSO = 'sem-acesso';

/** Chave do tipo padrão que tem tudo e não se edita (evita a academia ficar sem administrador). */
export const CHAVE_ADMINISTRADOR = 'administrador';

/** Tipo de acesso como a API o devolve (telas Permissões e Equipe). */
export type TipoDeAcesso = Schemas['TipoDeAcessoDto'];

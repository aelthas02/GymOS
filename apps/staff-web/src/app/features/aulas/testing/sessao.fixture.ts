import type { Schemas } from '@gymos/api-contracts';
import type { RespostaDeApi } from '../../../../../../e2e/src/fixture-de-tela';
import { perfil, respostasDaSessao as base } from '../../acesso/testing/sessao.fixture';

/** Administrador da Ritmo com o módulo Aulas ligado e todas as ações dele. */
const perfilComAulas: Schemas['PerfilDto'] = {
  ...perfil,
  permissoes: [
    ...perfil.permissoes,
    'aulas:criar',
    'aulas:editar',
    'aulas:excluir',
  ] satisfies Schemas['PerfilDto']['permissoes'],
};

export const respostasDaSessao: readonly RespostaDeApi[] = base.map((resposta) =>
  resposta.caminho === '/me' ? { ...resposta, corpo: perfilComAulas } : resposta,
);

/** O mesmo perfil com o módulo Aulas desligado para a academia. */
export const respostasComAulasDesligado: readonly RespostaDeApi[] = base.map((resposta) =>
  resposta.caminho === '/me'
    ? { ...resposta, corpo: { ...perfilComAulas, modulos: ['marketing', 'loja', 'saude'] } }
    : resposta,
);

export const idDaAula = (n: number): string =>
  `7a1b2c3d-0f6a-4d6b-9d37-6f0f7d6d${String(n).padStart(4, '0')}`;

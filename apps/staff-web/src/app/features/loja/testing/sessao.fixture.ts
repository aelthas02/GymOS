import type { Schemas } from '@gymos/api-contracts';
import type { RespostaDeApi } from '../../../../../../e2e/src/fixture-de-tela';
import { perfil, respostasDaSessao as base } from '../../acesso/testing/sessao.fixture';

/** Administrador da Ritmo com todas as ações da Loja. */
const perfilComLoja: Schemas['PerfilDto'] = {
  ...perfil,
  permissoes: [
    ...perfil.permissoes,
    'loja:criar',
    'loja:editar',
    'loja:excluir',
  ] satisfies Schemas['PerfilDto']['permissoes'],
};

export const respostasDaSessao: readonly RespostaDeApi[] = base.map((resposta) =>
  resposta.caminho === '/me' ? { ...resposta, corpo: perfilComLoja } : resposta,
);

/** O mesmo perfil com o módulo Loja desligado para a academia. */
export const respostasComLojaDesligada: readonly RespostaDeApi[] = base.map((resposta) =>
  resposta.caminho === '/me'
    ? { ...resposta, corpo: { ...perfilComLoja, modulos: ['aulas', 'marketing', 'saude'] } }
    : resposta,
);

export const idDaLoja = (n: number): string =>
  `6b1c2d3e-0f6a-4d6b-9d37-6f0f7d6d${String(n).padStart(4, '0')}`;

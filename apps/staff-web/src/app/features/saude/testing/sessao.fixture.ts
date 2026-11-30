import type { Schemas } from '@gymos/api-contracts';
import type { RespostaDeApi } from '../../../../../../e2e/src/fixture-de-tela';
import { perfil, respostasDaSessao as base } from '../../acesso/testing/sessao.fixture';

/** Administrador da Ritmo com as ações da Saúde. */
const perfilComSaude: Schemas['PerfilDto'] = {
  ...perfil,
  permissoes: [
    ...perfil.permissoes,
    'saude:criar',
    'saude:editar',
    'saude:avaliacoes:ver',
    'financeiro:criar',
    'permissoes:editar',
  ] satisfies Schemas['PerfilDto']['permissoes'],
};

export const respostasDaSessao: readonly RespostaDeApi[] = base.map((resposta) =>
  resposta.caminho === '/me' ? { ...resposta, corpo: perfilComSaude } : resposta,
);

/** O mesmo perfil com o módulo Saúde desligado para a academia. */
export const respostasComSaudeDesligada: readonly RespostaDeApi[] = base.map((resposta) =>
  resposta.caminho === '/me'
    ? { ...resposta, corpo: { ...perfilComSaude, modulos: ['aulas', 'marketing', 'loja'] } }
    : resposta,
);

export const idDaSaude = (n: number): string =>
  `7c2d3e4f-0f6a-4d6b-9d37-6f0f7d6e${String(n).padStart(4, '0')}`;

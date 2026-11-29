import type { Schemas } from '@gymos/api-contracts';
import type { RespostaDeApi } from '../../../../../../e2e/src/fixture-de-tela';
import { perfil, respostasDaSessao } from '../../acesso/testing/sessao.fixture';

/** O Administrador de `acesso`, mais as ações que a Recepção mostra. */
const perfilDaRecepcao: Schemas['PerfilDto'] = {
  ...perfil,
  permissoes: [...perfil.permissoes, 'recepcao:criar', 'financeiro:criar', 'alunos:editar'],
};

export const respostasDaRecepcao: readonly RespostaDeApi[] = [
  { caminho: '/me', corpo: perfilDaRecepcao },
  ...respostasDaSessao,
];

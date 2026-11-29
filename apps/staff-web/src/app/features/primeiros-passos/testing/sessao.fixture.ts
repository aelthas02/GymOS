import type { Schemas } from '@gymos/api-contracts';
import type { RespostaDeApi } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from '../../alunos/testing/sessao.fixture';

/** Carla Menezes, a administradora de `Passo1.html`, que está configurando a academia. */
const perfil: Schemas['PerfilDto'] = {
  id: '5f0b5a52-0f6a-4d6b-9d37-6f0f7d6d0c17',
  tipo: 'staff',
  nome: 'Carla Menezes',
  email: 'carla@academiaritmo.com',
  tipoDeAcesso: { id: '0d2f5c0e-6a6e-4f55-8a43-0d0b2a1f0a01', nome: 'Administrador' },
  modulos: [],
  permissoes: ['inicio:ver', 'configuracoes:ver', 'configuracoes.identidade:editar'],
};

export const respostasDaCarla: readonly RespostaDeApi[] = [
  { caminho: '/me', corpo: perfil },
  ...respostasDaSessao,
];

type Estado = Schemas['EstadoDosPrimeirosPassosDto'];

/** O progresso de quem concluiu os passos anteriores ao `passo`. */
export function progressoNoPasso(passo: number, mudancas: Partial<Estado> = {}): Estado {
  return {
    passoAtual: passo,
    situacoes: Array.from({ length: passo - 1 }, (_vazio, indice) => ({
      passo: indice + 1,
      situacao: 'concluido' as const,
    })),
    planos: [],
    funcionarioIds: [],
    dispositivoId: null,
    importacao: null,
    concluido: false,
    ...mudancas,
  };
}

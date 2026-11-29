import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { planosDoFixture } from '../../alunos/testing/sessao.fixture';
import { funcionarios } from './equipe.fixture';
import { progressoNoPasso, respostasDaCarla } from './sessao.fixture';

const identidade: Schemas['IdentidadeDoTenantDto'] = {
  nome: 'Academia Ritmo',
  corDestaque: '#22C98A',
  logotipoUrl: '/api/public/tenant/logotipo/4a1e7b92-6d3f-4c85-a920-000000000001.png',
};

const agentes: Schemas['ListaDeAgentesDto'] = { itens: [] };

/** `PassoFim.html`: tudo feito menos a catraca; 300 alunos e 12 linhas para corrigir. */
const fixture: FixtureDeTela = {
  respostas: [
    { caminho: '/public/tenant', corpo: identidade },
    {
      caminho: '/primeiros-passos',
      corpo: progressoNoPasso(6, {
        concluido: true,
        funcionarioIds: funcionarios.map((item) => item.id),
        importacao: {
          criados: 300,
          linhasComProblema: 12,
          linhas: Array.from({ length: 12 }, (_vazio, indice) => ({
            linha: (indice + 1) * 7,
            situacao: 'pulada' as const,
            motivo: 'CPF inválido',
          })),
        },
      }),
    },
    {
      caminho: '/planos',
      corpo: planosDoFixture.filter((plano) => plano.nome !== 'Semestral'),
    },
    { caminho: '/agentes-da-catraca', corpo: agentes },
    ...respostasDaCarla,
  ],
};

export default fixture;

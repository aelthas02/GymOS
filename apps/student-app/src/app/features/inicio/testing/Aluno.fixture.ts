import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from '../../../core/testing/sessao.fixture';
import { desempenhoDoPedro } from '../../desempenho/testing/AlunoDesempenho.fixture';
import { contratoDoPedro } from '../../plano/testing/AlunoPlano.fixture';
import { fichaDoPedro } from '../../treino/testing/AlunoTreino.fixture';

const reserva: Schemas['ReservaDoAppDto'] = {
  id: '4b2c3d4e-0000-4000-8000-000000000001',
  situacao: 'reservada',
  posicaoNaFila: null,
  confirmarAte: null,
  aulaId: '4b2c3d4e-0000-4000-8000-000000000002',
  nome: 'Spinning',
  data: '2026-11-19',
  horario: '18:30',
};

/** Fixture do Início (`Aluno.html`). */
export default {
  respostas: [
    ...respostasDaSessao(),
    { caminho: '/app/contrato', corpo: contratoDoPedro },
    { caminho: '/app/treino', corpo: { ...fichaDoPedro, feitosHoje: [] } },
    { caminho: '/app/treino/desempenho', corpo: desempenhoDoPedro },
    { caminho: '/app/aulas/reservas', corpo: [reserva] },
  ],
} satisfies FixtureDeTela;

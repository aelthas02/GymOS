import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from '../../../core/testing/sessao.fixture';

/** Os números de `AlunoDesempenho.html` (os mesmos do cartão "Meu desempenho" do Início). */
export const desempenhoDoPedro: Schemas['DesempenhoDoAlunoDto'] = {
  mes: { feitos: 14, meta: 16, percentual: 88 },
  semana: [true, true, false, true, true, false, false].map((treinou, i) => ({
    dia: `2026-11-${16 + i}`,
    treinou,
  })),
  sequenciaDeSemanas: 4,
  carga: {
    exercicio: 'Supino reto',
    pontos: [
      { dia: '2026-09-24', cargaKg: 32 },
      { dia: '2026-10-01', cargaKg: 34 },
      { dia: '2026-10-15', cargaKg: 34 },
      { dia: '2026-10-29', cargaKg: 36 },
      { dia: '2026-11-05', cargaKg: 38 },
      { dia: '2026-11-18', cargaKg: 40 },
    ],
    variacaoKg: 8,
    semanas: 8,
    texto: '+8 kg em 8 semanas',
  },
};

/** Fixture de `/desempenho`. */
export default {
  respostas: [
    ...respostasDaSessao(),
    { caminho: '/app/treino/desempenho', corpo: desempenhoDoPedro },
  ],
} satisfies FixtureDeTela;

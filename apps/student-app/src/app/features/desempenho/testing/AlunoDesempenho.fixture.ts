import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from '../../../core/testing/sessao.fixture';

const carga: Schemas['EvolucaoDeCargaDto'] = {
  exercicio: 'Supino reto',
  pontos: [
    { dia: '2026-09-24', cargaKg: 32, pesoDoCorpo: false, rotulo: '32 kg' },
    { dia: '2026-10-01', cargaKg: 34, pesoDoCorpo: false, rotulo: '34 kg' },
    { dia: '2026-10-15', cargaKg: 34, pesoDoCorpo: false, rotulo: '34 kg' },
    { dia: '2026-10-29', cargaKg: 36, pesoDoCorpo: false, rotulo: '36 kg' },
    { dia: '2026-11-05', cargaKg: 38, pesoDoCorpo: false, rotulo: '38 kg' },
    { dia: '2026-11-18', cargaKg: 40, pesoDoCorpo: false, rotulo: '40 kg' },
  ],
  variacaoKg: 8,
  semanas: 8,
  texto: '+8 kg em 8 semanas',
};

/** Os números de `AlunoDesempenho.html` (os mesmos do cartão "Meu desempenho" do Início). */
export const desempenhoDoPedro: Schemas['DesempenhoDoAlunoDto'] = {
  mes: { feitos: 14, meta: 16, percentual: 88 },
  semana: [true, true, false, true, true, false, false].map((treinou, i) => ({
    dia: `2026-11-${16 + i}`,
    treinou,
  })),
  sequenciaDeSemanas: 4,
  carga,
  semanas: [6200, 7900, 5100, 0, 7400, 8600, 9100, 4300].map((volumeKg, i) => ({
    inicio: new Date(Date.UTC(2026, 8, 28 + 7 * i)).toISOString().slice(0, 10),
    volumeKg,
    treinos: [3, 4, 2, 0, 3, 4, 4, 2][i] ?? 0,
  })),
  variacaoDoVolume: -53,
  metaSemanal: 4,
  evolucoes: [carga],
  indice: {
    atual: 78,
    semanas: [62, 70, 55, 41, 68, 80, 86, 78].map((valor, i) => ({
      inicio: new Date(Date.UTC(2026, 8, 28 + 7 * i)).toISOString().slice(0, 10),
      valor,
    })),
    componentes: { frequencia: 75, volume: 80, progressao: 70, constancia: 100 },
  },
};

/** Fixture de `/desempenho`. */
export default {
  respostas: [
    ...respostasDaSessao(),
    { caminho: '/app/treino/desempenho', corpo: desempenhoDoPedro },
  ],
} satisfies FixtureDeTela;

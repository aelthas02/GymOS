import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from '../../../core/testing/sessao.fixture';

const exercicio = (
  nome: string,
  series: number,
  repeticoes: number,
  cargaKg: number | null,
): Schemas['ExercicioDoAppDto'] => ({
  exercicioId: null,
  nome,
  series,
  repeticoes,
  cargaKg,
  pesoDoCorpo: cargaKg === null,
  descansoSegundos: 60,
  videoUrl: 'https://youtu.be/AAAAAAAAAAA',
  alternativas: [],
});

/** A ficha de `AlunoTreino.html`: treino A com 2 de 6 feitos. */
export const fichaDoPedro: Schemas['FichaDoAppDto'] = {
  hoje: '2026-11-19',
  treinoDeHoje: 'A',
  feitosHoje: [
    { treino: 'A', exercicio: 'Supino reto', esforco: null, noLugarDe: null },
    { treino: 'A', exercicio: 'Supino inclinado', esforco: null, noLugarDe: null },
  ],
  id: '3b2c3d4e-0000-4000-8000-000000000001',
  nome: 'Hipertrofia ABC',
  objetivo: 'Hipertrofia',
  nivel: 'intermediario',
  frequenciaSemanal: 4,
  divisao: 'ABC',
  validaAte: '2027-02-19',
  treinos: [
    {
      nome: 'A',
      foco: 'Peito e tríceps',
      duracaoEstimadaMin: 55,
      exercicios: [
        exercicio('Supino reto', 4, 10, 40),
        exercicio('Supino inclinado', 3, 12, 30),
        exercicio('Crucifixo', 3, 12, 14),
        exercicio('Tríceps testa', 3, 12, 20),
        exercicio('Tríceps corda', 3, 15, 25),
        exercicio('Mergulho', 3, 10, null),
      ],
    },
    {
      nome: 'B',
      foco: 'Costas',
      duracaoEstimadaMin: 45,
      exercicios: [exercicio('Puxada alta', 4, 10, 45)],
    },
    {
      nome: 'C',
      foco: 'Pernas',
      duracaoEstimadaMin: 55,
      exercicios: [exercicio('Agachamento', 4, 10, 60)],
    },
  ],
};

/** Fixture de `/treino` (`AlunoTreino.html`). */
export default {
  respostas: [...respostasDaSessao(), { caminho: '/app/treino', corpo: fichaDoPedro }],
} satisfies FixtureDeTela;

import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { idDaAula, respostasDaSessao } from './sessao.fixture';

type AulaDoDia = Schemas['AulaDoDiaDto'];

const CORES: Record<string, AulaDoDia['cor']> = {
  CrossFit: 'laranja',
  Spinning: 'azul',
  Zumba: 'roxo',
  Pilates: 'verde',
  'Jiu-Jitsu': 'amarelo',
  'Muay thai': 'vermelho',
};
const IDS = Object.keys(CORES);

export const aulaDoDia = (
  data: string,
  horario: string,
  nome: string,
  professorNome: string | null,
  ocupadas: number,
  vagas: number,
): AulaDoDia => ({
  aulaId: idDaAula(IDS.indexOf(nome) + 1),
  data,
  horario,
  nome,
  cor: CORES[nome] ?? 'azul',
  professorNome,
  ocupadas,
  vagas,
});

const dia = (numero: number, aulas: (data: string) => AulaDoDia[]): Schemas['DiaDaGradeDto'] => {
  const data = `2026-11-${15 + numero}`;
  return { data, diaDaSemana: numero, aulas: aulas(data) };
};

/** A semana de `AulasGrade.html` (16 a 21/11). */
export const grade: Schemas['GradeDaSemanaDto'] = {
  inicio: '2026-11-16',
  fim: '2026-11-22',
  anterior: '2026-11-09',
  proxima: '2026-11-23',
  dias: [
    dia(1, (d) => [
      aulaDoDia(d, '06:30', 'CrossFit', 'Diego', 18, 22),
      aulaDoDia(d, '07:30', 'Pilates', 'Lia', 10, 14),
      aulaDoDia(d, '18:30', 'Spinning', null, 20, 26),
      aulaDoDia(d, '19:30', 'Zumba', 'Camila', 14, 22),
    ]),
    dia(2, (d) => [
      aulaDoDia(d, '06:30', 'CrossFit', 'Diego', 17, 22),
      aulaDoDia(d, '19:30', 'Jiu-Jitsu', 'Marcos', 11, 20),
    ]),
    dia(3, (d) => [
      aulaDoDia(d, '07:30', 'Pilates', 'Lia', 11, 14),
      aulaDoDia(d, '18:30', 'Spinning', 'Lia', 21, 26),
      aulaDoDia(d, '19:30', 'Zumba', 'Camila', 15, 22),
    ]),
    dia(4, (d) => [
      aulaDoDia(d, '06:30', 'CrossFit', 'Diego', 19, 22),
      aulaDoDia(d, '19:30', 'Muay thai', 'Marcos', 9, 18),
    ]),
    dia(5, (d) => [
      aulaDoDia(d, '07:30', 'Pilates', 'Lia', 9, 14),
      aulaDoDia(d, '18:30', 'Spinning', 'Lia', 19, 26),
    ]),
    dia(6, (d) => [
      aulaDoDia(d, '09:00', 'CrossFit', 'Diego', 16, 22),
      aulaDoDia(d, '10:00', 'Zumba', 'Camila', 12, 22),
    ]),
  ],
};

const professor = (n: number, nome: string): Schemas['ProfissionalDto'] => ({
  id: `9c1b2c3d-0f6a-4d6b-9d37-6f0f7d6d000${n}`,
  nome,
  cargo: 'professor',
  cargoDescricao: null,
});

export const PROFESSORES = [
  professor(1, 'Camila'),
  professor(2, 'Diego'),
  professor(3, 'Lia'),
  professor(4, 'Marcos'),
];

export const regras: Schemas['ConfiguracaoDeAulasDto'] = {
  reservaPeloApp: true,
  antecedenciaMaximaDias: 7,
  cancelarSemPenalidadeHoras: 2,
  aberturaDias: 7,
  bloquearAposFaltas: 3,
  diasDeBloqueio: 7,
  avisarACadaFalta: true,
  listaDeEsperaAtiva: true,
  promoverPrimeiroDaFila: true,
  minutosParaConfirmar: 15,
  lembreteMinutos: 15,
  avisarAulaAlterada: true,
  avisarVagaLiberada: true,
  resumoDiarioAoProfessor: false,
  quemMarcaPresenca: 'professor_e_catraca',
  fecharPresencaMinutos: 20,
};

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaSessao,
    { caminho: '/aulas/grade', corpo: grade },
    { caminho: '/funcionarios/profissionais?cargo=professor', corpo: PROFESSORES },
    { caminho: '/aulas/configuracoes', corpo: regras },
  ],
};

export default fixture;

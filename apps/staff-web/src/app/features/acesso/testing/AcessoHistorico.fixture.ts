import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { frequenciaPorHorario } from './AcessoAoVivo.fixture';
import { respostasDaSessao } from './sessao.fixture';

const idDoAluno = (numero: number): string => `9c2e5a10-4d7b-4f31-8a52-000000000${300 + numero}`;

const aluno = (
  numero: number,
  nome: string,
  planoNome: string,
  treinos: number,
  alerta: 'comum' | 'urgente' | null,
  diasSemTreinar: number,
): Schemas['FrequenciaDoAlunoDto'] => ({
  alunoId: idDoAluno(numero),
  nome,
  planoNome,
  treinos,
  ultimoTreino: '2026-11-18',
  diasSemTreinar,
  alerta,
});

/** As cinco linhas de `AcessoHistorico.html`, de 312 alunos. */
const porAluno: Schemas['PaginaDeFrequenciaPorAlunoDto'] = {
  mes: '2026-11',
  total: 312,
  totalDeAlunos: 312,
  proximoCursor: null,
  itens: [
    aluno(1, 'Larissa Nunes', 'Anual', 12, null, 1),
    aluno(2, 'Bruno Lima', 'Trimestral', 9, null, 2),
    aluno(3, 'Marina Costa', 'Semestral', 3, 'comum', 4),
    aluno(4, 'Rafael Souza', 'Mensal', 0, 'urgente', 21),
    aluno(5, 'Juliana Prado', 'Mensal', 1, 'urgente', 14),
  ],
};

/** 271 alunos com presença e 3.035 presenças no mês: média de 11,2. */
const presencas: Schemas['PresencasDoMesDto'] = {
  mes: '2026-11',
  total: 3035,
  alunos: Array.from({ length: 271 }, (_, i) => ({
    alunoId: idDoAluno(i + 1),
    presencas: i < 54 ? 12 : 11,
  })),
};

const risco = (
  numero: number,
  nome: string,
  tipo: 'sem_treinar' | 'queda',
): Schemas['AlunoEmRiscoDto'] => ({
  alunoId: idDoAluno(numero),
  nome,
  professorId: null,
  nivel: tipo === 'queda' ? 'comum' : 'urgente',
  tipo,
  diasSemTreinar: null,
  quedaPercentual: tipo === 'queda' ? 50 : null,
  desde: '2026-11-10T11:00:00.000Z',
});

const emRisco: Schemas['PaginaDeAlunosEmRiscoDto'] = {
  itens: [
    risco(3, 'Marina Costa', 'queda'),
    risco(4, 'Rafael Souza', 'sem_treinar'),
    risco(5, 'Juliana Prado', 'sem_treinar'),
  ],
  total: 41,
  urgentes: 27,
  comuns: 14,
  proximoCursor: null,
  destinatarios: ['gerencia'],
};

const alertas: Schemas['ConfiguracaoDosAlertasDto'] = {
  diasSemTreinar: 7,
  urgenteAposDias: 15,
  quedaPercentual: 40,
  ignorarFeriasETrancados: true,
  horaDaVerificacao: '08:00',
  destinatarios: ['gerencia'],
  mensagemAoAluno: false,
};

/** As barras de "Check-ins por dia da semana", de segunda a domingo. */
const semana: Schemas['FrequenciaPorDiaDaSemanaDto'] = {
  mes: '2026-11',
  diasEncerrados: 18,
  dias: [310, 290, 304, 279, 240, 121, 59].map((media, i) => ({
    diaDaSemana: i + 1,
    checkins: media * 3,
    media,
  })),
};

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaSessao,
    { caminho: /^\/acesso\/frequencia\/por-aluno\?/, corpo: porAluno },
    { caminho: '/acesso/frequencia/presencas-do-mes?mes=2026-11', corpo: presencas },
    { caminho: '/acesso/frequencia/por-horario', corpo: frequenciaPorHorario },
    { caminho: /^\/acesso\/frequencia\/alunos-em-risco\?/, corpo: emRisco },
    { caminho: '/configuracoes/alertas', corpo: alertas },
    { caminho: '/acesso/frequencia/por-dia-da-semana?mes=2026-11', corpo: semana },
    // Os filtros começam em "Todos": as listas só importam quando a pessoa os abre.
    { caminho: '/planos', corpo: [] },
    { caminho: '/funcionarios/profissionais?cargo=professor', corpo: [] },
  ],
};

export default fixture;

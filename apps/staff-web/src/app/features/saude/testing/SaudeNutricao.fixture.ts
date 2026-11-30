import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { idDaSaude, respostasDaSessao } from './sessao.fixture';

const RENATA = { id: idDaSaude(900), nome: 'Renata Alves' };

const resumo: Schemas['ResumoDaNutricaoDto'] = {
  consultasNaSemana: 11,
  canceladasOuFaltas: 3,
  planosAtivos: 46,
  receitaNoMesCentavos: 210000,
  mes: '2026-11-01',
  retornosPendentes: 5,
  diasParaORetorno: 30,
};

const consulta = (
  n: number,
  alunoNome: string,
  data: string,
  horario: string,
  dia: Schemas['ConsultaDeNutricaoDto']['dia'],
  tipo: Schemas['TipoDeConsulta'],
  situacao: Schemas['SituacaoDaConsulta'] = 'confirmada',
): Schemas['ConsultaDeNutricaoDto'] => ({
  id: idDaSaude(600 + n),
  alunoId: idDaSaude(n),
  alunoNome,
  tipo,
  situacao,
  data,
  horario,
  dia,
});

/**
 * As linhas de "Consultas agendadas". A tela pula a consulta de Pedro (sexta, 11h) que a grade mostra:
 * a API lista todas em ordem (docs/design/inconsistencias.md).
 */
const consultas: Schemas['ConsultaDeNutricaoDto'][] = [
  consulta(1, 'Marina Costa', '2026-11-19', '14:00', 'hoje', 'primeira'),
  consulta(2, 'Paulo Reis', '2026-11-19', '15:00', 'hoje', 'retorno', 'aguardando'),
  consulta(3, 'Larissa Nunes', '2026-11-20', '09:00', 'amanha', 'retorno'),
  consulta(4, 'Bruno Lima', '2026-11-23', '10:00', 'outro', 'primeira'),
];

type Celula = Schemas['ConsultaDaGradeDeNutricaoDto'];

const vazia = (estado: 'livre' | 'almoco'): Celula => ({
  estado,
  consultaId: null,
  nome: null,
  outras: 0,
});
const LIVRE = vazia('livre');
let marcadas = 0;
const com = (nome: string, estado: Schemas['SituacaoDaConsulta']): Celula => ({
  estado,
  consultaId: idDaSaude(700 + ++marcadas),
  nome,
  outras: 0,
});

/** A grade de 16 a 20 de novembro, de segunda a sexta. */
const linhas: Schemas['LinhaDaGradeDeNutricaoDto'][] = [
  { hora: 8, celulas: [LIVRE, LIVRE, LIVRE, LIVRE, LIVRE] },
  {
    hora: 9,
    celulas: [
      com('Ana', 'realizada'),
      LIVRE,
      com('Davi', 'realizada'),
      LIVRE,
      com('Larissa', 'confirmada'),
    ],
  },
  { hora: 10, celulas: [LIVRE, com('Marta', 'realizada'), LIVRE, LIVRE, LIVRE] },
  {
    hora: 11,
    celulas: [
      com('Lucas', 'realizada'),
      LIVRE,
      com('Ana', 'cancelada'),
      LIVRE,
      com('Pedro', 'confirmada'),
    ],
  },
  { hora: 12, celulas: Array.from({ length: 5 }, () => vazia('almoco')) },
  { hora: 13, celulas: [LIVRE, LIVRE, LIVRE, LIVRE, LIVRE] },
  {
    hora: 14,
    celulas: [
      com('Davi', 'realizada'),
      com('Lucas', 'nao_compareceu'),
      LIVRE,
      com('Marina', 'confirmada'),
      LIVRE,
    ],
  },
  {
    hora: 15,
    celulas: [LIVRE, LIVRE, com('Lucas', 'realizada'), com('Paulo', 'aguardando'), LIVRE],
  },
  { hora: 16, celulas: [com('Marta', 'cancelada'), com('Ana', 'realizada'), LIVRE, LIVRE, LIVRE] },
  { hora: 17, celulas: [LIVRE, LIVRE, LIVRE, LIVRE, LIVRE] },
];

const agenda: Schemas['GradeDeNutricaoDto'] = {
  profissional: RENATA,
  diasDeAtendimento: [1, 2, 3, 4, 5],
  inicio: '08:00',
  fim: '17:00',
  semana: '2026-11-16',
  hoje: '2026-11-19',
  dias: ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'],
  linhas,
  totais: { realizadas: 7, aRealizar: 4, canceladas: 2, naoCompareceu: 1 },
};

const plano = (
  n: number,
  alunoNome: string,
  objetivo: string,
  kcal: number,
  situacao: Schemas['SituacaoDoPlano'] = 'ativo',
): Schemas['PlanoAlimentarNaListaDto'] => ({
  id: idDaSaude(800 + n),
  alunoId: idDaSaude(n),
  alunoNome,
  situacao,
  enviado: true,
  objetivo,
  kcal,
});

const planos: Schemas['PaginaDePlanosAlimentaresDto'] = {
  proximoCursor: null,
  itens: [
    plano(1, 'Marina Costa', 'Emagrecimento', 1600),
    plano(2, 'Paulo Reis', 'Hipertrofia', 2900),
    plano(3, 'Larissa Nunes', 'Manutenção', 1900, 'revisar'),
    plano(5, 'Pedro Almeida', 'Hipertrofia', 2700),
  ],
};

const PEDRO = idDaSaude(5);

const alunos: Schemas['PaginaDeAlunosDto'] = {
  contadores: { todos: 1, em_dia: 1, a_vencer: 0, em_atraso: 0 },
  proximoCursor: null,
  itens: [
    {
      id: PEDRO,
      nome: 'Pedro Almeida',
      plano: null,
      situacao: 'em_dia',
      estadoDoContrato: 'ativo',
      diasDeAtraso: 0,
      venceEmDias: null,
    },
  ],
};

const consultaDaMarina: Schemas['ConsultaDeNutricaoAbertaDto'] = {
  ...(consultas[0] as Schemas['ConsultaDeNutricaoDto']),
  profissionalNome: RENATA.nome,
  checkInEm: null,
  faltaNoCancelamento: false,
  pagamento: null,
  podeConfirmar: false,
  podeRegistrarPresenca: false,
  podeRemarcar: true,
  podeCancelar: true,
  podeCobrar: true,
};

const planoDaMarina: Schemas['PlanoAlimentarAbertoDto'] = {
  id: idDaSaude(801),
  alunoId: idDaSaude(1),
  alunoNome: 'Marina Costa',
  profissionalNome: RENATA.nome,
  situacao: 'ativo',
  objetivo: 'Emagrecimento',
  kcal: 1600,
  orientacoes: 'Cinco refeições por dia.',
  criadoEm: '2026-11-12T13:00:00.000Z',
  enviadoEm: '2026-11-12T13:00:00.000Z',
};

const horarios: Schemas['HorariosLivresDto'] = { horarios: ['13:00', '16:00', '17:00'] };

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaSessao,
    { caminho: '/saude/nutricao/resumo', corpo: resumo },
    { caminho: '/saude/nutricao/consultas', corpo: consultas },
    { caminho: '/saude/nutricao/agenda', corpo: agenda },
    { caminho: '/saude/nutricao/planos', corpo: planos },
    { caminho: `/saude/nutricao/consultas/${idDaSaude(601)}`, corpo: consultaDaMarina },
    { caminho: `/saude/nutricao/planos/${idDaSaude(801)}`, corpo: planoDaMarina },
    { caminho: /^\/saude\/nutricao\/horarios\?data=/, corpo: horarios },
    { caminho: /^\/alunos\?busca=/, corpo: alunos },
    { caminho: `/saude/avaliacoes/alunos/${PEDRO}/autorizacao`, corpo: { autorizado: true } },
  ],
};

export default fixture;

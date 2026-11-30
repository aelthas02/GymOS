import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from '../../../core/testing/sessao.fixture';

const consulta: Schemas['ProximaConsultaNoAppDto'] = {
  cancelamentoSemPenalidadeHoras: 24,
  consulta: {
    id: '9b2c3d4e-0000-4000-8000-000000000001',
    tipo: 'retorno',
    situacao: 'confirmada',
    data: '2026-11-19',
    horario: '15:00',
    duracaoMinutos: 40,
    profissionalNome: 'Renata Alves',
    cancelamentoGeraFalta: false,
    podeRemarcar: true,
  },
};

const avaliacao: Schemas['UltimaAvaliacaoDto'] = {
  avaliacao: {
    data: '2026-11-12',
    avaliadorNome: 'Renata Alves',
    pesoDecimos: 824,
    alturaCm: 178,
    imcDecimos: 260,
    gorduraDecimos: 213,
    massaMagraDecimos: 621,
    cinturaDecimos: null,
    quadrilDecimos: null,
    bracoDecimos: null,
    restricoes: null,
    variacoes: { pesoDecimos: -12, gorduraDecimos: -8, massaMagraDecimos: 6 },
  },
};

const personal: Schemas['PersonalNoAppDto'] = {
  sessoesRestantes: 2,
  cancelamentoSemPerderHoras: 12,
  duracaoMinutos: 60,
  pacotes: [],
  proximas: [],
  professores: [],
};

/** Fixture de `/saude` (`AlunoSaude.html`). */
export default {
  relogio: '2026-11-16T12:00:00.000Z',
  respostas: [
    ...respostasDaSessao(),
    { caminho: '/app/saude/consultas/proxima', corpo: consulta },
    { caminho: '/app/saude/avaliacao', corpo: avaliacao },
    { caminho: '/app/saude/personal', corpo: personal },
  ],
} satisfies FixtureDeTela;

import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import type { AcessoAoVivo } from '../models/acesso';
import { respostasDaSessao } from './sessao.fixture';

const contagem: Schemas['ChecksInDeHojeDto'] = { dia: '2026-11-19', liberados: 86, negados: 3 };

const ocupacao: Schemas['OcupacaoAgoraDto'] = {
  presentes: 41,
  capacidade: 120,
  permanenciaMaximaHoras: 3,
};

/**
 * Os alertas de `AcessoAoVivo.html`: a tela fala em 3 negados "por plano vencido", mesmo com o
 * Rafael negado por atraso na lista (inconsistencias.md).
 */
const alertasDoDia: Schemas['AlertasDoDiaDto'] = {
  dia: '2026-11-19',
  atrasados: [
    {
      alunoId: '9c2e5a10-4d7b-4f31-8a52-000000000204',
      nome: 'Rafael Souza',
      diasDeAtraso: 6,
      tentativaEm: '2026-11-19T10:38:00.000Z',
    },
  ],
  negados: 3,
  negadosPorMotivo: [
    { motivo: 'contrato_encerrado', motivoTexto: 'Contrato encerrado', quantidade: 3 },
  ],
};

/** Horários e alturas do gráfico da tela; 18h é o pico, com a média de 74 pessoas. */
const MEDIAS: readonly (readonly [hora: number, media: number])[] = [
  [6, 12],
  [7, 48],
  [9, 32],
  [11, 23],
  [13, 19],
  [15, 37],
  [18, 74],
  [19, 78],
  [20, 42],
  [22, 11],
];

export const frequenciaPorHorario: Schemas['FrequenciaPorHorarioDto'] = {
  de: '2026-10-21',
  ate: '2026-11-19',
  dias: 30,
  faixas: MEDIAS.map(([hora, media]) => ({ hora, entradas: media * 30, mediaPorDia: media })),
  horarioMaisCheio: 18,
};

export const alertasDeDispositivo: Schemas['ListaDeAlertasDeDispositivoDto'] = {
  itens: [
    {
      id: 'b7d0c1a2-3e4f-4a5b-8c6d-000000000001',
      dispositivoId: 'd1a2b3c4-0000-4000-8000-000000000002',
      nome: 'Catraca 2',
      desde: '2026-11-19T10:12:00.000Z',
      voltouEm: '2026-11-19T10:16:00.000Z',
      aberto: false,
      duracaoEmSegundos: 240,
      texto: 'Catraca 2 ficou 4 minutos sem resposta às 07:12 e já voltou',
    },
  ],
};

export function acessoDoFluxo(
  numero: number,
  hora: string,
  nome: string,
  metodo: AcessoAoVivo['metodo'],
  resultado: AcessoAoVivo['resultado'] = 'liberado',
): AcessoAoVivo {
  const negado = resultado === 'negado';
  return {
    tipo: 'acesso',
    acessoId: `a1b2c3d4-0000-4000-8000-0000000000${String(numero).padStart(2, '0')}`,
    alunoId: `9c2e5a10-4d7b-4f31-8a52-0000000002${String(numero).padStart(2, '0')}`,
    nome,
    unidadeId: '7a8b9c0d-0000-4000-8000-000000000001',
    dispositivoId: null,
    metodo,
    direcao: 'entrada',
    resultado,
    motivo: negado ? 'mensalidade_em_atraso' : null,
    motivoTexto: negado ? 'Mensalidade em atraso' : null,
    registradoEm: `2026-11-19T${hora}:00-03:00`,
  };
}

/** "Acessos de agora", do mais novo ao mais antigo, como a API devolve. */
const recentes: Schemas['PaginaDeAcessosRecentesDto'] = {
  proximoCursor: null,
  itens: [
    acessoDoFluxo(6, '07:42', 'Paulo Reis', 'facial'),
    acessoDoFluxo(5, '07:40', 'Marina Costa', 'qr_code'),
    acessoDoFluxo(4, '07:38', 'Rafael Souza', 'biometria', 'negado'),
    acessoDoFluxo(3, '07:35', 'Pedro Almeida', 'facial'),
    acessoDoFluxo(2, '07:31', 'Juliana Prado', 'facial', 'tolerancia'),
    acessoDoFluxo(1, '07:29', 'Larissa Nunes', 'biometria'),
  ],
};

const fixture: FixtureDeTela = {
  relogio: '2026-11-19T07:42:00-03:00',
  respostas: [
    ...respostasDaSessao,
    { caminho: '/acesso/frequencia/checkins-de-hoje', corpo: contagem },
    { caminho: '/acesso/frequencia/por-horario', corpo: frequenciaPorHorario },
    { caminho: '/acesso/ocupacao', corpo: ocupacao },
    { caminho: '/acesso/alertas-do-dia', corpo: alertasDoDia },
    { caminho: '/acesso/recentes?limite=50', corpo: recentes },
    { caminho: '/dispositivos/alertas', corpo: alertasDeDispositivo },
  ],
};

export default fixture;

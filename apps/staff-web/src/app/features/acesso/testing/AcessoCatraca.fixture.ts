import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from './sessao.fixture';

const AGENTE = 'c0a1b2c3-0000-4000-8000-000000000001';

const dispositivo = (
  numero: number,
  nome: string,
  local: string,
  metodos: Schemas['DispositivoDto']['metodos'],
  online = true,
  tipo: Schemas['DispositivoDto']['tipo'] = 'catraca',
): Schemas['DispositivoDto'] => ({
  id: `d1a2b3c4-0000-4000-8000-00000000000${numero}`,
  nome,
  tipo,
  local,
  metodos,
  unidadeId: null,
  agenteId: AGENTE,
  online,
  // O offline parou de responder duas horas antes das 09:00 do relógio da tela.
  ultimoBatimentoEm: online ? '2026-11-19T11:59:40.000Z' : '2026-11-19T10:00:00.000Z',
});

const dispositivos: Schemas['ListaDeDispositivosDto'] = {
  itens: [
    dispositivo(1, 'Catraca 1', 'Entrada principal', ['facial', 'biometria']),
    dispositivo(2, 'Catraca 2', 'Saída e aulas', ['facial']),
    dispositivo(3, 'Leitor QR', 'Recepção', ['qr_code'], true, 'leitor'),
    dispositivo(4, 'Catraca 3', 'Área de lutas', ['biometria'], false),
  ],
};

export const regras: Schemas['ConfiguracaoDeAcessoDto'] = {
  bloqueioPorAtrasoDias: 7,
  abertura: '05:00',
  fechamento: '23:00',
  limitePorDia: 1,
  antiPassback: true,
};

const agentes: Schemas['ListaDeAgentesDto'] = {
  itens: [
    {
      id: AGENTE,
      nome: 'Computador da recepção',
      online: true,
      versaoDoAgente: '1.0.0',
      ultimoBatimentoEm: '2026-11-19T11:59:40.000Z',
      ultimaSincronizacaoEm: '2026-11-19T11:59:00.000Z',
      revogadoEm: null,
      pareadoEm: '2026-11-01T12:00:00.000Z',
    },
  ],
};

const alunos: Schemas['PaginaDeAlunosDto'] = {
  itens: [
    {
      id: '9c2e5a10-4d7b-4f31-8a52-000000000401',
      nome: 'Paulo Reis',
      plano: null,
      situacao: 'em_dia',
      estadoDoContrato: 'ativo',
      diasDeAtraso: 0,
      venceEmDias: null,
    },
  ],
  proximoCursor: null,
  contadores: { todos: 1, em_dia: 1, a_vencer: 0, em_atraso: 0 },
};

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaSessao,
    { caminho: '/dispositivos', corpo: dispositivos },
    { caminho: '/configuracoes/acesso', corpo: regras },
    { caminho: '/agentes-da-catraca', corpo: agentes },
    { caminho: /^\/alunos\?/, corpo: alunos },
  ],
};

export default fixture;

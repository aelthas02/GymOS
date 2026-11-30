import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from '../../../core/testing/sessao.fixture';

const aviso = (
  numero: number,
  tipo: Schemas['AvisoDto']['tipo'],
  titulo: string,
  texto: string,
  criadoEm: string,
  lido: boolean,
): Schemas['AvisoDto'] => ({
  id: `5b2c3d4e-0000-4000-8000-00000000000${numero}`,
  tipo,
  titulo,
  texto,
  link: null,
  lido,
  criadoEm,
});

const pagina: Schemas['PaginaDeAvisosDto'] = {
  naoLidos: 2,
  proximoCursor: null,
  itens: [
    aviso(
      1,
      'plano',
      'Plano vence em 14/dez',
      'Renove com 1 toque e mantenha seus acessos.',
      '2026-11-19T11:00:00.000Z',
      false,
    ),
    aviso(
      2,
      'comunicado',
      'Zumba aos sábados, 9h',
      'Nova turma com a Profa. Camila. Reserve pelo app.',
      '2026-11-18T15:00:00.000Z',
      false,
    ),
    aviso(
      3,
      'reserva',
      'Reserva confirmada',
      'Spinning, quarta 18h30, bike 12.',
      '2026-11-18T13:00:00.000Z',
      true,
    ),
    aviso(
      4,
      'ficha',
      'Ficha atualizada',
      'Seu professor ajustou o treino A.',
      '2026-11-16T13:00:00.000Z',
      true,
    ),
    aviso(
      5,
      'comunicado',
      'Manutenção da piscina',
      'Fechada no domingo, das 8h às 12h.',
      '2026-11-14T13:00:00.000Z',
      true,
    ),
  ],
};

/** Fixture de `/avisos` (`AlunoAvisos.html`). */
export default {
  respostas: [...respostasDaSessao(), { caminho: '/app/avisos', corpo: pagina }],
} satisfies FixtureDeTela;

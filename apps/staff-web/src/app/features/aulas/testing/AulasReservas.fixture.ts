import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { aulaDoDia } from './AulasGrade.fixture';
import { respostasDaSessao } from './sessao.fixture';

const HOJE = '2026-11-19';

const crossfit = aulaDoDia(HOJE, '06:30', 'CrossFit', 'Diego', 18, 22);

const hoje: Schemas['AulasDeHojeDto'] = {
  data: HOJE,
  aulas: [
    crossfit,
    aulaDoDia(HOJE, '07:30', 'Pilates', 'Lia', 10, 14),
    aulaDoDia(HOJE, '18:30', 'Spinning', null, 20, 26),
    aulaDoDia(HOJE, '19:30', 'Zumba', 'Camila', 14, 22),
  ],
};

const reserva = (
  n: number,
  alunoNome: string,
  situacao: Schemas['ReservaDaListaDto']['situacao'],
  posicaoNaFila: number | null = null,
): Schemas['ReservaDaListaDto'] => ({
  id: `8b1b2c3d-0f6a-4d6b-9d37-6f0f7d6d000${n}`,
  alunoId: `5f0b5a52-0f6a-4d6b-9d37-6f0f7d6d000${n}`,
  alunoNome,
  situacao,
  posicaoNaFila,
  confirmarAte: null,
});

/** A aula e a tabela de `AulasReservas.html`. */
const detalhe: Schemas['DetalheDaOcorrenciaDto'] = {
  ...crossfit,
  hoje: true,
  substituicao: 'padrao',
  presencaFechada: false,
  reservas: [
    reserva(1, 'Pedro Almeida', 'presente'),
    reserva(2, 'Larissa Nunes', 'presente'),
    reserva(3, 'Marina Costa', 'reservada'),
    reserva(4, 'Bruno Lima', 'reservada'),
    reserva(5, 'Paulo Reis', 'na_fila', 1),
    reserva(6, 'Camila Duarte', 'na_fila', 2),
  ],
};

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaSessao,
    { caminho: '/aulas/hoje', corpo: hoje },
    { caminho: `/aulas/${crossfit.aulaId}/ocorrencias/${HOJE}`, corpo: detalhe },
  ],
};

export default fixture;

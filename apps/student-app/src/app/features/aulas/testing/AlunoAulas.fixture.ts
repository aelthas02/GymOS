import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from '../../../core/testing/sessao.fixture';

const DIA = '2026-11-18';

function aula(
  numero: number,
  nome: string,
  horario: string,
  vagasLivres: number,
  extra: Partial<Schemas['AulaDoAppDto']> = {},
): Schemas['AulaDoAppDto'] {
  return {
    aulaId: `5b2c3d4e-0000-4000-8000-00000000000${numero}`,
    data: DIA,
    horario,
    nome,
    cor: 'verde',
    professorNome: 'Camila',
    vagas: 20,
    ocupadas: 20 - vagasLivres,
    vagasLivres,
    naFila: 0,
    modalidade: 'coletiva',
    duracaoMinutos: 60,
    exigeReserva: true,
    listaDeEspera: true,
    incluidaNoPlano: true,
    reservaAberta: true,
    minhaReserva: null,
    ...extra,
  };
}

const minha = (
  situacao: Schemas['MinhaReservaDto']['situacao'],
  posicaoNaFila: number | null,
): Schemas['MinhaReservaDto'] => ({
  id: '6b2c3d4e-0000-4000-8000-000000000001',
  situacao,
  posicaoNaFila,
  confirmarAte: null,
});

const reserva = (
  numero: number,
  nome: string,
  horario: string,
  situacao: Schemas['ReservaDoAppDto']['situacao'],
): Schemas['ReservaDoAppDto'] => ({
  id: `6b2c3d4e-0000-4000-8000-00000000001${numero}`,
  situacao,
  posicaoNaFila: situacao === 'na_fila' ? 1 : null,
  confirmarAte: null,
  aulaId: `5b2c3d4e-0000-4000-8000-00000000000${numero}`,
  nome,
  data: DIA,
  horario,
});

const doDia: Schemas['AulasDoAppDto'] = {
  data: DIA,
  bloqueadoAte: null,
  aulas: [
    aula(1, 'CrossFit', '06:30', 2),
    aula(2, 'Spinning', '18:30', 0, { minhaReserva: minha('reservada', null) }),
    aula(3, 'Zumba', '19:30', 3),
    aula(4, 'Jiu-Jitsu', '20:30', 0, { modalidade: 'luta', minhaReserva: minha('na_fila', 1) }),
  ],
};

/** Fixture de `/aulas` (`AlunoAulas.html`). */
export default {
  relogio: '2026-11-18T12:00:00.000Z',
  respostas: [
    ...respostasDaSessao(),
    { caminho: `/app/aulas?data=${DIA}`, corpo: doDia },
    {
      caminho: '/app/aulas/reservas',
      corpo: [
        reserva(2, 'Spinning', '18:30', 'reservada'),
        reserva(4, 'Jiu-Jitsu', '20:30', 'na_fila'),
      ],
    },
  ],
} satisfies FixtureDeTela;

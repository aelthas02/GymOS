import { diasEntre } from '../../alunos/domain/datas';
import type { DataCivil } from '../../platform/domain/relogio';
import type { ConfiguracaoDeAulas } from './configuracao';

// Reserva (T28): quem ocupa vaga, a fila de espera, o prazo de cancelamento, as faltas e o bloqueio.
// TypeScript puro; o instante vem de quem chama.

/**
 * `aguardando_confirmacao` é o primeiro da fila chamado para uma vaga liberada: a vaga fica guardada
 * até `confirmarAte`.
 */
export const SITUACOES_DA_RESERVA = [
  'reservada',
  'aguardando_confirmacao',
  'na_fila',
  'cancelada',
  'presente',
  'falta',
] as const;
export type SituacaoDaReserva = (typeof SITUACOES_DA_RESERVA)[number];

export const MOTIVOS_DE_CANCELAMENTO = [
  'aluno',
  'recepcao',
  'sem_confirmacao',
  'presenca_fechada',
  'aula_alterada',
] as const;
export type MotivoDeCancelamento = (typeof MOTIVOS_DE_CANCELAMENTO)[number];

/** Ocupam vaga: nunca podem passar das vagas da aula. */
export const SITUACOES_QUE_OCUPAM_VAGA: readonly SituacaoDaReserva[] = [
  'reservada',
  'aguardando_confirmacao',
  'presente',
  'falta',
];

export const ocupaVaga = (situacao: SituacaoDaReserva): boolean =>
  SITUACOES_QUE_OCUPAM_VAGA.includes(situacao);

export const contarOcupadas = (reservas: readonly { situacao: SituacaoDaReserva }[]): number =>
  reservas.filter((reserva) => ocupaVaga(reserva.situacao)).length;

/** A fila, na ordem de chegada (a posição é o índice mais um). */
export function filaDeEspera<T extends { situacao: SituacaoDaReserva; entrouEm: Date; id: string }>(
  reservas: readonly T[],
): T[] {
  return reservas
    .filter((reserva) => reserva.situacao === 'na_fila')
    .sort((a, b) => a.entrouEm.getTime() - b.entrouEm.getTime() || a.id.localeCompare(b.id));
}

export type RecusaDaReserva =
  | 'reserva_pelo_app_desligada'
  | 'fora_da_antecedencia'
  | 'aula_ja_comecou'
  | 'aluno_bloqueado'
  | 'sem_contrato'
  | 'modalidade_fora_do_plano'
  | 'ja_reservada'
  | 'aula_lotada';

export const MENSAGEM_DA_RECUSA: Record<RecusaDaReserva, string> = {
  reserva_pelo_app_desligada: 'A reserva pelo app está desligada. Fale com a recepção.',
  fora_da_antecedencia: 'A reserva desta aula ainda não abriu.',
  aula_ja_comecou: 'Esta aula já começou.',
  aluno_bloqueado: 'Reservas bloqueadas por faltas.',
  sem_contrato: 'O aluno não tem um contrato ativo.',
  modalidade_fora_do_plano: 'O plano do aluno não inclui esta aula.',
  ja_reservada: 'O aluno já está nesta aula.',
  aula_lotada: 'A aula está lotada e não tem lista de espera.',
};

/** Quantos dias antes a reserva abre: o menor entre a antecedência máxima e a abertura. */
export const diasDeAntecedencia = (
  config: Pick<ConfiguracaoDeAulas, 'antecedenciaMaximaDias' | 'aberturaDias'>,
): number => Math.min(config.antecedenciaMaximaDias, config.aberturaDias);

/** Dias de calendário em São Paulo entre hoje e a aula: 7 ainda reserva, 8 não. */
export const dentroDaAntecedencia = (
  hoje: DataCivil,
  data: DataCivil,
  config: Pick<ConfiguracaoDeAulas, 'antecedenciaMaximaDias' | 'aberturaDias'>,
): boolean => diasEntre(hoje, data) <= diasDeAntecedencia(config);

export type DestinoDaReserva = 'reservada' | 'na_fila' | 'lotada';

/** Com vaga, reserva; lotada, entra na fila (se houver lista de espera). */
export function destinoDaReserva(
  ocupadas: number,
  vagas: number,
  comListaDeEspera: boolean,
): DestinoDaReserva {
  if (ocupadas < vagas) {
    return 'reservada';
  }
  return comListaDeEspera ? 'na_fila' : 'lotada';
}

/**
 * Cancelar gera falta quando falta menos que o prazo para a aula: com limite de 2h, cancelar às
 * exatas 2h não gera; 1h59 antes gera. Só quem tinha a vaga confirmada leva falta.
 */
export function cancelamentoGeraFalta(
  situacao: SituacaoDaReserva,
  agora: Date,
  inicio: Date,
  config: Pick<ConfiguracaoDeAulas, 'cancelarSemPenalidadeHoras'>,
): boolean {
  return (
    situacao === 'reservada' &&
    inicio.getTime() - agora.getTime() < config.cancelarSemPenalidadeHoras * 3_600_000
  );
}

/** Prazo para confirmar a vaga liberada, nunca depois do início da aula. */
export function prazoDeConfirmacao(
  agora: Date,
  inicio: Date,
  config: Pick<ConfiguracaoDeAulas, 'minutosParaConfirmar'>,
): Date {
  return new Date(
    Math.min(agora.getTime() + config.minutosParaConfirmar * 60_000, inicio.getTime()),
  );
}

/** Depois deste instante a presença está fechada. */
export const fechamentoDaPresenca = (
  inicio: Date,
  config: Pick<ConfiguracaoDeAulas, 'fecharPresencaMinutos'>,
): Date => new Date(inicio.getTime() + config.fecharPresencaMinutos * 60_000);

/** Quanto antes do início a passagem na catraca já vale como presença na aula. */
export const MINUTOS_ANTES_PARA_A_CATRACA = 60;

export function passagemValeParaAula(
  passagem: Date,
  inicio: Date,
  config: Pick<ConfiguracaoDeAulas, 'fecharPresencaMinutos'>,
): boolean {
  return (
    passagem.getTime() >= inicio.getTime() - MINUTOS_ANTES_PARA_A_CATRACA * 60_000 &&
    passagem.getTime() <= fechamentoDaPresenca(inicio, config).getTime()
  );
}

export interface Bloqueio {
  inicio: Date;
  ate: Date;
}

/**
 * Penalidade: ao juntar N faltas ainda não punidas, o aluno fica N dias sem reservar. Zero faltas
 * desliga o bloqueio.
 */
export function bloqueioPorFaltas(
  faltasPendentes: number,
  agora: Date,
  config: Pick<ConfiguracaoDeAulas, 'bloquearAposFaltas' | 'diasDeBloqueio'>,
): Bloqueio | null {
  if (config.bloquearAposFaltas === 0 || faltasPendentes < config.bloquearAposFaltas) {
    return null;
  }
  return {
    inicio: agora,
    ate: new Date(agora.getTime() + config.diasDeBloqueio * 86_400_000),
  };
}

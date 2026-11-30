import { diasEntre } from '../../alunos/domain/datas';
import type { DataCivil } from '../../platform/domain/relogio';

// Consulta de nutrição (T30b): situações, check-in, cancelamento com ou sem falta, falta automática e
// "retornos pendentes". TypeScript puro.

export const SITUACOES_DA_CONSULTA = [
  'aguardando',
  'confirmada',
  'realizada',
  'cancelada',
  'nao_compareceu',
] as const;
export type SituacaoDaConsulta = (typeof SITUACOES_DA_CONSULTA)[number];

export const TIPOS_DE_CONSULTA = ['primeira', 'retorno'] as const;
export type TipoDeConsulta = (typeof TIPOS_DE_CONSULTA)[number];

/** As que ainda vão acontecer (ou esperam o check-in). */
export const SITUACOES_EM_ABERTO: readonly SituacaoDaConsulta[] = ['confirmada', 'aguardando'];

export const ANTECEDENCIA_DO_CHECK_IN_MINUTOS = 60;
/** Até onde se agenda: evita um ano digitado errado. */
export const DIAS_MAXIMOS_DE_ANTECEDENCIA = 90;
/** "Retornos pendentes": sem consulta há mais de N dias. */
export const DIAS_PARA_O_RETORNO = 30;

export const emAberto = (situacao: SituacaoDaConsulta): boolean =>
  SITUACOES_EM_ABERTO.includes(situacao);

export type MotivoDaRecusa =
  | 'horario_ocupado'
  | 'dia_sem_atendimento'
  | 'fora_do_horario'
  | 'almoco'
  | 'no_passado'
  | 'muito_distante'
  | 'sem_profissional'
  | 'situacao'
  | 'fora_do_prazo'
  | 'cedo_para_o_check_in'
  | 'ja_paga';

const TEXTO_DA_RECUSA: Readonly<Record<MotivoDaRecusa, string>> = {
  horario_ocupado: 'Já há uma consulta nesse horário. Escolha outro.',
  dia_sem_atendimento: 'Não há atendimento nesse dia.',
  fora_do_horario: 'O horário está fora do atendimento.',
  almoco: 'O horário cruza o intervalo de almoço.',
  no_passado: 'Escolha um horário que ainda não passou.',
  muito_distante: `Agende com até ${DIAS_MAXIMOS_DE_ANTECEDENCIA} dias de antecedência.`,
  sem_profissional: 'Não há nutricionista ativa na equipe.',
  situacao: 'A situação da consulta não permite essa ação.',
  fora_do_prazo: 'O prazo para remarcar sem penalidade já passou.',
  cedo_para_o_check_in: `O check-in abre ${ANTECEDENCIA_DO_CHECK_IN_MINUTOS} minutos antes da consulta.`,
  ja_paga: 'A consulta já foi paga.',
};

export class ConsultaRecusadaError extends Error {
  constructor(readonly motivo: MotivoDaRecusa) {
    super(TEXTO_DA_RECUSA[motivo]);
    this.name = 'ConsultaRecusadaError';
  }
}

/** Cancelar a menos de N horas gera falta; às exatas N horas ainda não. */
export const cancelamentoGeraFalta = (inicio: Date, agora: Date, horas: number): boolean =>
  inicio.getTime() - agora.getTime() < horas * 60 * 60 * 1000;

export const podeFazerCheckIn = (
  consulta: { situacao: SituacaoDaConsulta; inicio: Date },
  agora: Date,
): boolean =>
  // "Não compareceu" aceita o check-in atrasado: corrige a falta marcada pela rotina.
  (emAberto(consulta.situacao) || consulta.situacao === 'nao_compareceu') &&
  agora.getTime() >= consulta.inicio.getTime() - ANTECEDENCIA_DO_CHECK_IN_MINUTOS * 60_000;

/** Último dia realizado há mais de 30 dias e nenhuma consulta marcada. */
export const retornoPendente = (
  ultimaRealizada: DataCivil,
  hoje: DataCivil,
  temConsultaMarcada: boolean,
): boolean => !temConsultaMarcada && diasEntre(ultimaRealizada, hoje) > DIAS_PARA_O_RETORNO;

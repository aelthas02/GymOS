import type { DataCivil } from '../../platform/domain/relogio';
import { somarDias } from '../../alunos/domain/datas';
import { ConfiguracaoDaSaudeInvalidaError } from './configuracao';

// Agenda da nutricionista (T30b): dias e horários de atendimento, duração da consulta e almoço (bloco
// "Nutrição" de SaudeConfig). Horários são de São Paulo (UTC−3, sem horário de verão desde 2019).

export interface ConfiguracaoDeNutricao {
  /** Funcionário nutricionista dono da agenda; nulo é a primeira nutricionista ativa. */
  profissionalId: string | null;
  /** 1 é segunda-feira e 7 é domingo. */
  diasDeAtendimento: number[];
  inicio: string;
  /** Último horário em que uma consulta pode começar (a referência mostra a linha das 17h livre). */
  fim: string;
  duracaoMinutos: number;
  /** Os dois nulos: sem intervalo. */
  almocoInicio: string | null;
  almocoFim: string | null;
  /** Cancelar até N horas antes não gera falta. */
  cancelamentoSemPenalidadeHoras: number;
  /** "Não compareceu" automático para a consulta que terminou sem check-in. */
  faltaAutomatica: boolean;
  /** Lembrete ao aluno N horas antes; 0 desliga (a tela não tem o campo). */
  lembreteHorasAntes: number;
}

export const CONFIGURACAO_PADRAO_DE_NUTRICAO: ConfiguracaoDeNutricao = {
  profissionalId: null,
  diasDeAtendimento: [1, 2, 3, 4, 5],
  inicio: '08:00',
  fim: '17:00',
  duracaoMinutos: 50,
  almocoInicio: '12:00',
  almocoFim: '13:00',
  cancelamentoSemPenalidadeHoras: 24,
  faltaAutomatica: true,
  lembreteHorasAntes: 24,
};

export const FORMATO_DE_HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

export const emMinutos = (horario: string): number => {
  const [hora = 0, minuto = 0] = horario.split(':').map(Number);
  return hora * 60 + minuto;
};

export const doisDigitos = (numero: number): string => String(numero).padStart(2, '0');

export const comoHorario = (minutos: number): string =>
  `${doisDigitos(Math.floor(minutos / 60))}:${doisDigitos(minutos % 60)}`;

/** O instante (UTC) de um dia e horário de São Paulo. */
export const instanteDaAgenda = (data: DataCivil, horario: string): Date =>
  new Date(`${data}T${horario}:00-03:00`);

const DESLOCAMENTO_DE_SAO_PAULO_MS = 3 * 60 * 60 * 1000;

/** Dia e horário de São Paulo de um instante. */
export function diaEHorarioDe(instante: Date): { data: DataCivil; horario: string } {
  const local = new Date(instante.getTime() - DESLOCAMENTO_DE_SAO_PAULO_MS).toISOString();
  return { data: local.slice(0, 10) as DataCivil, horario: local.slice(11, 16) };
}

/** 1 (segunda) a 7 (domingo). */
export function diaDaSemanaDe(data: DataCivil): number {
  return new Date(`${data}T00:00:00Z`).getUTCDay() || 7;
}

export const segundaDe = (data: DataCivil): DataCivil => somarDias(data, 1 - diaDaSemanaDe(data));

const noAlmoco = (config: ConfiguracaoDeNutricao, de: number, ate: number): boolean =>
  config.almocoInicio !== null &&
  config.almocoFim !== null &&
  de < emMinutos(config.almocoFim) &&
  ate > emMinutos(config.almocoInicio);

export type MotivoForaDaAgenda = 'dia_sem_atendimento' | 'fora_do_horario' | 'almoco';

/** Por que a agenda não aceita uma consulta nesse dia e horário (nulo quando aceita). */
export function motivoForaDaAgenda(
  config: ConfiguracaoDeNutricao,
  data: DataCivil,
  horario: string,
): MotivoForaDaAgenda | null {
  if (!config.diasDeAtendimento.includes(diaDaSemanaDe(data))) {
    return 'dia_sem_atendimento';
  }
  const de = emMinutos(horario);
  if (de < emMinutos(config.inicio) || de > emMinutos(config.fim)) {
    return 'fora_do_horario';
  }
  return noAlmoco(config, de, de + config.duracaoMinutos) ? 'almoco' : null;
}

/** Os horários oferecidos num dia: de hora em hora a partir do início, fora do almoço. */
export function horariosDaAgenda(config: ConfiguracaoDeNutricao, data: DataCivil): string[] {
  const horarios: string[] = [];
  for (let minuto = emMinutos(config.inicio); minuto <= emMinutos(config.fim); minuto += 60) {
    const horario = comoHorario(minuto);
    if (motivoForaDaAgenda(config, data, horario) === null) {
      horarios.push(horario);
    }
  }
  return horarios;
}

/** A linha de uma hora cheia da grade cai no intervalo de almoço. */
export const horaDeAlmoco = (config: ConfiguracaoDeNutricao, hora: number): boolean =>
  config.almocoInicio !== null &&
  config.almocoFim !== null &&
  hora * 60 >= emMinutos(config.almocoInicio) &&
  hora * 60 < emMinutos(config.almocoFim);

/** Dois intervalos [início, fim) que se cruzam. */
export const sobrepoe = (a: { inicio: Date; fim: Date }, b: { inicio: Date; fim: Date }): boolean =>
  a.inicio < b.fim && b.inicio < a.fim;

function recusar(motivo: string): never {
  throw new ConfiguracaoDaSaudeInvalidaError(motivo);
}

function inteiroEntre(valor: number, minimo: number, maximo: number, nome: string): number {
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    recusar(`${nome}: use um número de ${minimo} a ${maximo}.`);
  }
  return valor;
}

function horarioValido(horario: string, nome: string): string {
  return FORMATO_DE_HORARIO.test(horario) ? horario : recusar(`${nome}: use o formato 08:00.`);
}

export function validarConfiguracaoDeNutricao(
  config: ConfiguracaoDeNutricao,
): ConfiguracaoDeNutricao {
  const dias = [...new Set(config.diasDeAtendimento)].sort((a, b) => a - b);
  if (dias.length === 0 || dias.some((dia) => !Number.isInteger(dia) || dia < 1 || dia > 7)) {
    recusar('Escolha ao menos um dia de atendimento.');
  }
  const inicio = horarioValido(config.inicio, 'Início do atendimento');
  const fim = horarioValido(config.fim, 'Fim do atendimento');
  if (emMinutos(fim) <= emMinutos(inicio)) {
    recusar('O atendimento precisa terminar depois de começar.');
  }
  const { almocoInicio, almocoFim } = config;
  if ((almocoInicio === null) !== (almocoFim === null)) {
    recusar('Informe o começo e o fim do almoço, ou deixe os dois vazios.');
  }
  if (almocoInicio !== null && almocoFim !== null) {
    horarioValido(almocoInicio, 'Começo do almoço');
    horarioValido(almocoFim, 'Fim do almoço');
    if (emMinutos(almocoFim) <= emMinutos(almocoInicio)) {
      recusar('O almoço precisa terminar depois de começar.');
    }
  }
  return {
    profissionalId: config.profissionalId,
    diasDeAtendimento: dias,
    inicio,
    fim,
    duracaoMinutos: inteiroEntre(config.duracaoMinutos, 10, 240, 'Duração da consulta'),
    almocoInicio,
    almocoFim,
    cancelamentoSemPenalidadeHoras: inteiroEntre(
      config.cancelamentoSemPenalidadeHoras,
      0,
      168,
      'Cancelar sem penalidade até',
    ),
    faltaAutomatica: config.faltaAutomatica,
    lembreteHorasAntes: inteiroEntre(config.lembreteHorasAntes, 0, 168, 'Lembrete da consulta'),
  };
}

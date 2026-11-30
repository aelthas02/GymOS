/** Formatação de datas do app. Só apresentação: prazos e situações vêm calculados da API. */
const FUSO = 'America/Sao_Paulo';
const UM_DIA_MS = 86_400_000;

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** O dia civil (AAAA-MM-DD) de um instante em São Paulo. */
export function diaEmSaoPaulo(instante: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(instante);
}

const numeroDoMes = (dia: string): number => Number(dia.slice(5, 7)) - 1;

export const nomeDoMes = (dia: string): string => MESES[numeroDoMes(dia)] ?? '';

export const mesCurto = (dia: string): string => nomeDoMes(dia).slice(0, 3);

/** "14/dez" */
export const diaEMes = (dia: string): string =>
  `${dia.slice(8, 10)}/${mesCurto(dia).toLowerCase()}`;

/** "14/12/2026" */
export const diaCompleto = (dia: string): string => dia.slice(0, 10).split('-').reverse().join('/');

const diferencaEmDias = (de: string, ate: string): number =>
  Math.round((Date.parse(ate) - Date.parse(de)) / UM_DIA_MS);

const diaDaSemana = (dia: string): string =>
  DIAS_CURTOS[new Date(`${dia}T00:00:00Z`).getUTCDay()] ?? '';

/** "Hoje", "Ontem", o dia da semana na última semana, ou "02/nov". */
export function quandoFoi(instante: string, agora: Date): string {
  const dia = diaEmSaoPaulo(new Date(instante));
  const dias = diferencaEmDias(dia, diaEmSaoPaulo(agora));
  if (dias <= 0) return 'Hoje';
  if (dias === 1) return 'Ontem';
  return dias < 7 ? diaDaSemana(dia) : diaEMes(dia);
}

/** "Hoje", "Amanhã" ou "Qua, 25/nov", para um dia que ainda vem. */
export function quandoSera(dia: string, agora: Date): string {
  const dias = diferencaEmDias(diaEmSaoPaulo(agora), dia);
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  return `${diaDaSemana(dia)}, ${diaEMes(dia)}`;
}

/** "18:30" vira "18h30"; "09:00" vira "9h". */
export function horaCurta(horario: string): string {
  const [hora = '0', minuto = '00'] = horario.split(':');
  return minuto === '00' ? `${Number(hora)}h` : `${Number(hora)}h${minuto}`;
}

import { HttpErrorResponse } from '@angular/common/http';
import { cssVar, type WeekDay, type WeekItem } from '@gymos/ui';
import type { AulaDoDia, EstadoDaTela, GradeDaSemana, ReservaDaLista } from '../models/aulas';

export const estadoDoErro = (falha: unknown): EstadoDaTela =>
  falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro';

export const DIAS_CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;

export const nomesDosDias = (dias: readonly number[]): string =>
  dias.map((dia) => DIAS_CURTOS[dia - 1]).join(', ');

export const corDaAula = (cor: AulaDoDia['cor']): string => cssVar(`aula-${cor}`);

/** "18:30" vira "18h30", como nas telas. */
export const horarioDaTela = (horario: string): string => horario.replace(':', 'h');

/** Aceita "19h30", "19:30" e "1930"; devolve `HH:MM` ou nulo. */
export function lerHorario(texto: string): string | null {
  const achado = /^(\d{1,2})\s*[h:]?\s*(\d{2})$/i.exec(texto.trim());
  if (!achado) {
    return null;
  }
  const horas = Number(achado[1]);
  const minutos = Number(achado[2]);
  return horas < 24 && minutos < 60
    ? `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`
    : null;
}

export const primeiroNome = (nome: string): string => nome.trim().split(/\s+/)[0] ?? nome;

export const chaveDaAula = (aula: Pick<AulaDoDia, 'aulaId' | 'data'>): string =>
  `${aula.aulaId}:${aula.data}`;

function cartao(aula: AulaDoDia): WeekItem {
  return {
    id: chaveDaAula(aula),
    time: horarioDaTela(aula.horario),
    title: aula.nome,
    color: corDaAula(aula.cor),
    alert: aula.professorNome === null,
    lines: [
      aula.professorNome === null
        ? { text: 'Sem professor', tone: 'danger' }
        : { text: primeiroNome(aula.professorNome) },
      { text: `${aula.ocupadas}/${aula.vagas}` },
    ],
  };
}

export const semanaDaGrade = (grade: GradeDaSemana): WeekDay[] =>
  grade.dias.map((dia) => ({
    label: DIAS_CURTOS[dia.diaDaSemana - 1] ?? '',
    items: dia.aulas.map(cartao),
  }));

/** Coluna "Presença" de Reservas e presença. */
export function textoDaPresenca(reserva: ReservaDaLista): string {
  switch (reserva.situacao) {
    case 'presente':
      return 'Presente';
    case 'falta':
      return 'Falta';
    case 'na_fila':
      return `${reserva.posicaoNaFila}º da fila`;
    case 'aguardando_confirmacao':
      return 'Confirmando a vaga';
    default:
      return 'Aguardando';
  }
}

const formatoDoDia = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'UTC',
  day: '2-digit',
  month: '2-digit',
});

/** "19/11" de um dia `AAAA-MM-DD`. */
export const diaEMes = (data: string): string => formatoDoDia.format(new Date(`${data}T00:00:00Z`));

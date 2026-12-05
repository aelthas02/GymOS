import { minutosDoHorario } from '@gymos/shared-acesso';
import { diasEntre, somarDias } from '../../alunos/domain/datas';
import { type DataCivil, FUSO_PADRAO } from '../../platform/domain/relogio';

// Aula (T28): a grade de aulas coletivas e lutas. TypeScript puro. Dias da semana de 1 (segunda) a
// 7 (domingo); o horário é o de parede de São Paulo (`HH:MM`).

export const MODALIDADES_DE_AULA = ['coletiva', 'luta'] as const;
export type ModalidadeDeAula = (typeof MODALIDADES_DE_AULA)[number];

/** Cores dos cartões da grade (AulasGrade.html); o front traduz a chave para o token. */
export const CORES_DE_AULA = ['laranja', 'azul', 'roxo', 'verde', 'amarelo', 'vermelho'] as const;
export type CorDeAula = (typeof CORES_DE_AULA)[number];

export const LIMITE_DO_NOME_DA_AULA = 60;

export interface DadosDaAula {
  nome: string;
  modalidade: ModalidadeDeAula;
  /** Funcionário (T26a); nulo é "aula sem professor". */
  professorId: string | null;
  dias: number[];
  horario: string;
  duracaoMinutos: number;
  vagas: number;
  exigirReserva: boolean;
  listaDeEspera: boolean;
  notificar: boolean;
  notificarMinutosAntes: number;
}

export interface Aula extends DadosDaAula {
  id: string;
  cor: CorDeAula;
  /** Linha de apoio no app ("Turma da manhã"); sem campo no painel. */
  descricao?: string | null;
  criadoEm: Date;
  excluidaEm: Date | null;
}

export class AulaInvalidaError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'AulaInvalidaError';
  }
}

const inteiroEntre = (valor: number, minimo: number, maximo: number): boolean =>
  Number.isSafeInteger(valor) && valor >= minimo && valor <= maximo;

/** Valida e normaliza o formulário "Nova aula". */
export function validarAula(dados: DadosDaAula): DadosDaAula {
  const nome = dados.nome.trim();
  if (nome === '' || nome.length > LIMITE_DO_NOME_DA_AULA) {
    throw new AulaInvalidaError(`O nome deve ter de 1 a ${LIMITE_DO_NOME_DA_AULA} caracteres.`);
  }
  if (!(MODALIDADES_DE_AULA as readonly string[]).includes(dados.modalidade)) {
    throw new AulaInvalidaError('A modalidade é aula coletiva ou luta.');
  }
  const dias = [...new Set(dados.dias)].sort((a, b) => a - b);
  if (dias.length === 0 || !dias.every((dia) => inteiroEntre(dia, 1, 7))) {
    throw new AulaInvalidaError('Escolha ao menos um dia da semana.');
  }
  try {
    minutosDoHorario(dados.horario);
  } catch {
    throw new AulaInvalidaError('Informe o horário no formato HH:MM.');
  }
  if (!inteiroEntre(dados.duracaoMinutos, 10, 240)) {
    throw new AulaInvalidaError('A duração vai de 10 a 240 minutos.');
  }
  if (!inteiroEntre(dados.vagas, 1, 500)) {
    throw new AulaInvalidaError('As vagas vão de 1 a 500.');
  }
  if (!inteiroEntre(dados.notificarMinutosAntes, 1, 1440)) {
    throw new AulaInvalidaError('O lembrete vai de 1 a 1440 minutos antes.');
  }
  return { ...dados, nome, dias };
}

/** A cor menos usada entre as aulas ativas (a primeira, no empate). */
export function proximaCor(usadas: readonly CorDeAula[]): CorDeAula {
  const vezes = (cor: CorDeAula) => usadas.filter((usada) => usada === cor).length;
  return CORES_DE_AULA.reduce((melhor, cor) => (vezes(cor) < vezes(melhor) ? cor : melhor));
}

/** 1 é segunda-feira; 7, domingo. */
export function diaDaSemana(data: DataCivil): number {
  const dia = new Date(`${data}T00:00:00Z`).getUTCDay();
  return dia === 0 ? 7 : dia;
}

export function segundaDaSemanaDe(data: DataCivil): DataCivil {
  return somarDias(data, 1 - diaDaSemana(data));
}

function deslocamentoEmMs(instante: number): number {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_PADRAO,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instante);
  const parte = (tipo: Intl.DateTimeFormatPartTypes): number =>
    Number(partes.find((item) => item.type === tipo)?.value ?? 0);
  return (
    Date.UTC(
      parte('year'),
      parte('month') - 1,
      parte('day'),
      parte('hour'),
      parte('minute'),
      parte('second'),
    ) - instante
  );
}

/** O instante do horário de parede de São Paulo num dia (19/11, 18h30 → 21:30 UTC). */
export function instanteEmSaoPaulo(data: DataCivil, horario: string): Date {
  const local = Date.parse(`${data}T${horario}:00Z`);
  const aproximado = local - deslocamentoEmMs(local);
  return new Date(local - deslocamentoEmMs(aproximado));
}

/** Há aula nesse dia: é um dia da grade e a aula não foi excluída antes dele. */
export function acontece(aula: Pick<Aula, 'dias'>, data: DataCivil): boolean {
  return aula.dias.includes(diaDaSemana(data));
}

/** Datas entre `de` e `ate`, inclusive, em que a aula acontece. */
export function datasDaAula(aula: Pick<Aula, 'dias'>, de: DataCivil, ate: DataCivil): DataCivil[] {
  const total = diasEntre(de, ate);
  return Array.from({ length: Math.max(0, total + 1) }, (_, i) => somarDias(de, i)).filter((data) =>
    acontece(aula, data),
  );
}

/** "06h30", como nas telas. */
export const horarioDaTela = (horario: string): string => horario.replace(':', 'h');

const NOME_DO_DIA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;
export const nomeDoDia = (dia: number): string => NOME_DO_DIA[dia - 1] ?? '';

const NOME_DO_DIA_POR_EXTENSO = [
  'segunda',
  'terça',
  'quarta',
  'quinta',
  'sexta',
  'sábado',
  'domingo',
] as const;
export const diaPorExtenso = (dia: number): string => NOME_DO_DIA_POR_EXTENSO[dia - 1] ?? '';

/**
 * A modalidade cabe no plano (`MODALIDADES` do plano, T15a): luta exige "Lutas"; aula coletiva
 * exige "Aulas" (todas as coletivas) ou a modalidade com o nome da própria aula (Spinning,
 * Funcional).
 */
export function planoIncluiAula(
  modalidadesDoPlano: readonly string[],
  aula: Pick<DadosDaAula, 'nome' | 'modalidade'>,
): boolean {
  const normalizar = (texto: string) => texto.trim().toLocaleLowerCase('pt-BR');
  const doPlano = new Set(modalidadesDoPlano.map(normalizar));
  // "Aulas coletivas" no plano vale por todas as aulas da grade, lutas inclusive.
  if (doPlano.has('aulas coletivas')) {
    return true;
  }
  return aula.modalidade === 'luta'
    ? doPlano.has('lutas')
    : doPlano.has('aulas') || doPlano.has(normalizar(aula.nome));
}

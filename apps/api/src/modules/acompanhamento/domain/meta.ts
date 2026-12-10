import { diasEntre, ehDataCivil, somarDias } from '../../alunos/domain/datas';
import type { DataCivil } from '../../platform/domain/relogio';

// Meta mensurável do aluno (acompanhamento): tipo, valor inicial, alvo e prazo, e o progresso até o
// valor de hoje. TypeScript puro: quem chama traz o "hoje" e a medida atual.

export const TIPOS_DE_META = ['gordura', 'peso', 'massa_magra', 'carga', 'frequencia'] as const;
export type TipoDeMeta = (typeof TIPOS_DE_META)[number];

/** Tipos que vêm da avaliação física: dado de saúde, só com o consentimento do aluno. */
export const TIPOS_DA_AVALIACAO: readonly TipoDeMeta[] = ['gordura', 'peso', 'massa_magra'];

export function ehTipoDeMeta(valor: unknown): valor is TipoDeMeta {
  return typeof valor === 'string' && (TIPOS_DE_META as readonly string[]).includes(valor);
}

interface RegraDoTipo {
  nome: string;
  minimo: number;
  maximo: number;
  /** Unidade depois do número ("%", " kg"). */
  sufixo: string;
  /** Unidade do ritmo mensal ("p.p.", "kg"). */
  ritmo: string;
}

export const REGRAS_DA_META: Readonly<Record<TipoDeMeta, RegraDoTipo>> = {
  gordura: { nome: 'Gordura', minimo: 1, maximo: 75, sufixo: '%', ritmo: 'p.p.' },
  peso: { nome: 'Peso', minimo: 20, maximo: 400, sufixo: ' kg', ritmo: 'kg' },
  massa_magra: { nome: 'Massa magra', minimo: 10, maximo: 300, sufixo: ' kg', ritmo: 'kg' },
  carga: { nome: 'Carga', minimo: 0, maximo: 1000, sufixo: ' kg', ritmo: 'kg' },
  frequencia: { nome: 'Frequência', minimo: 1, maximo: 7, sufixo: ' por semana', ritmo: 'treino' },
};

/** O prazo vai até 3 anos à frente. */
const PRAZO_MAXIMO_EM_DIAS = 3 * 366;
const LIMITE_DO_EXERCICIO = 120;

export class MetaInvalidaError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'MetaInvalidaError';
  }
}

export interface DadosDaMeta {
  tipo: TipoDeMeta;
  /** Só no tipo `carga`. */
  exercicio: string | null;
  valorInicial: number;
  valorAlvo: number;
  inicio: DataCivil;
  prazo: DataCivil;
}

export interface MetaDoAluno extends DadosDaMeta {
  id: string;
  alunoId: string;
  definidaPorId: string;
  atualizadaEm: Date;
}

const umaCasa = (valor: number): number => Math.round(valor * 10) / 10;

/** Confere faixas, exercício e datas; devolve a meta normalizada (uma casa decimal). */
export function validarMeta(
  entrada: {
    tipo: unknown;
    exercicio?: string | null;
    valorInicial: number;
    valorAlvo: number;
    inicio?: string | null;
    prazo: string;
  },
  hoje: DataCivil,
): DadosDaMeta {
  if (!ehTipoDeMeta(entrada.tipo)) {
    throw new MetaInvalidaError('Escolha o tipo da meta.');
  }
  const tipo = entrada.tipo;
  const regra = REGRAS_DA_META[tipo];
  const exercicio = tipo === 'carga' ? (entrada.exercicio ?? '').trim() : '';
  if (tipo === 'carga' && !exercicio) {
    throw new MetaInvalidaError('Escolha o exercício da meta de carga.');
  }
  if (exercicio.length > LIMITE_DO_EXERCICIO) {
    throw new MetaInvalidaError('Nome do exercício muito longo.');
  }
  const valores = [entrada.valorInicial, entrada.valorAlvo].map(umaCasa);
  const [valorInicial = 0, valorAlvo = 0] = valores;
  for (const valor of valores) {
    if (!Number.isFinite(valor) || valor < regra.minimo || valor > regra.maximo) {
      throw new MetaInvalidaError(
        `${regra.nome}: informe valores de ${regra.minimo} a ${regra.maximo}${regra.sufixo}.`,
      );
    }
  }
  if (valorInicial === valorAlvo) {
    throw new MetaInvalidaError('O valor alvo precisa ser diferente do valor inicial.');
  }
  const inicio = entrada.inicio ?? hoje;
  if (!ehDataCivil(inicio) || inicio > hoje) {
    throw new MetaInvalidaError('O dia do valor inicial não pode ser depois de hoje.');
  }
  if (!ehDataCivil(entrada.prazo) || entrada.prazo <= hoje) {
    throw new MetaInvalidaError('O prazo precisa ser depois de hoje.');
  }
  if (entrada.prazo > somarDias(hoje, PRAZO_MAXIMO_EM_DIAS)) {
    throw new MetaInvalidaError('O prazo vai até 3 anos à frente.');
  }
  return {
    tipo,
    exercicio: tipo === 'carga' ? exercicio : null,
    valorInicial,
    valorAlvo,
    inicio,
    prazo: entrada.prazo,
  };
}

export const SITUACOES_DA_META = [
  'alcancada',
  'dentro_do_prazo',
  'atencao',
  'prazo_vencido',
  'inicio',
  'sem_medida',
] as const;
export type SituacaoDaMeta = (typeof SITUACOES_DA_META)[number];

export const TEXTO_DA_SITUACAO: Readonly<Record<SituacaoDaMeta, string>> = {
  alcancada: 'meta alcançada',
  dentro_do_prazo: 'dentro do prazo',
  atencao: 'atenção',
  prazo_vencido: 'prazo vencido',
  inicio: 'começando',
  sem_medida: 'sem medida atual',
};

/** A medida de hoje: a última avaliação, a última carga ou a média semanal de treinos. */
export interface MedidaAtual {
  valor: number;
  dia: DataCivil;
}

export interface ProgressoDaMeta {
  atual: MedidaAtual | null;
  /** Do início à meta, de 0 a 1; nulo sem medida. */
  fracao: number | null;
  /** Por mês, no sentido da meta (negativo quando a meta é reduzir). */
  ritmoAtual: number | null;
  ritmoNecessario: number | null;
  situacao: SituacaoDaMeta;
}

const DIAS_POR_MES = 30.44;
/** Com menos de meio mês desde o início, ainda não há ritmo a medir. */
const MESES_MINIMOS_PARA_O_RITMO = 0.5;

export function progressoDaMeta(
  meta: DadosDaMeta,
  atual: MedidaAtual | null,
  hoje: DataCivil,
): ProgressoDaMeta {
  if (!atual) {
    return {
      atual: null,
      fracao: null,
      ritmoAtual: null,
      ritmoNecessario: null,
      situacao: 'sem_medida',
    };
  }
  const total = meta.valorAlvo - meta.valorInicial;
  const sentido = Math.sign(total);
  const andado = atual.valor - meta.valorInicial;
  const fracao = Math.min(1, Math.max(0, andado / total));
  const alcancada = sentido * (atual.valor - meta.valorAlvo) >= 0;
  const decorridos = diasEntre(meta.inicio, atual.dia) / DIAS_POR_MES;
  const restantes = diasEntre(hoje, meta.prazo) / DIAS_POR_MES;
  const ritmoAtual =
    meta.tipo === 'frequencia' || decorridos < MESES_MINIMOS_PARA_O_RITMO
      ? null
      : umaCasa(andado / decorridos);
  const ritmoNecessario =
    meta.tipo === 'frequencia' || restantes <= 0 || alcancada
      ? null
      : umaCasa((meta.valorAlvo - atual.valor) / Math.max(restantes, MESES_MINIMOS_PARA_O_RITMO));
  let situacao: SituacaoDaMeta;
  if (alcancada) {
    situacao = 'alcancada';
  } else if (restantes <= 0) {
    situacao = 'prazo_vencido';
  } else if (meta.tipo === 'frequencia') {
    situacao = 'atencao';
  } else if (ritmoAtual === null || ritmoNecessario === null) {
    situacao = 'inicio';
  } else {
    situacao = sentido * ritmoAtual >= sentido * ritmoNecessario ? 'dentro_do_prazo' : 'atencao';
  }
  return { atual, fracao, ritmoAtual, ritmoNecessario, situacao };
}

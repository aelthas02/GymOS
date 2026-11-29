// Regras da avaliação física (T30a). TypeScript puro. Medidas em inteiros, sem ponto flutuante: peso,
// gordura, massa magra e circunferências em décimos (82,4 kg = 824; 18,2% = 182) e altura em cm.

import { diasEntre, somarDias } from '../../alunos/domain/datas';
import type { DataCivil } from '../../platform/domain/relogio';

export const CAMPOS_DE_MEDIDA = [
  'peso',
  'altura',
  'gordura',
  'massaMagra',
  'cintura',
  'quadril',
  'braco',
] as const;
export type CampoDeMedida = (typeof CAMPOS_DE_MEDIDA)[number];

/** Sem peso e altura não há IMC: são sempre exigidos, mesmo que a configuração não os liste. */
export const CAMPOS_SEMPRE_OBRIGATORIOS: readonly CampoDeMedida[] = ['peso', 'altura'];

export interface Medidas {
  pesoDecimos: number;
  alturaCm: number;
  gorduraDecimos: number | null;
  massaMagraDecimos: number | null;
  cinturaDecimos: number | null;
  quadrilDecimos: number | null;
  bracoDecimos: number | null;
}

export type MedidasInformadas = { [C in keyof Medidas]?: number | null };

interface Limite {
  chave: keyof Medidas;
  nome: string;
  minimo: number;
  maximo: number;
  /** Texto da faixa aceita, na unidade que a pessoa digita. */
  faixa: string;
}

export const LIMITES: Readonly<Record<CampoDeMedida, Limite>> = {
  peso: { chave: 'pesoDecimos', nome: 'Peso', minimo: 200, maximo: 4000, faixa: '20 a 400 kg' },
  altura: { chave: 'alturaCm', nome: 'Altura', minimo: 80, maximo: 250, faixa: '80 a 250 cm' },
  gordura: { chave: 'gorduraDecimos', nome: 'Gordura', minimo: 10, maximo: 750, faixa: '1 a 75%' },
  massaMagra: {
    chave: 'massaMagraDecimos',
    nome: 'Massa magra',
    minimo: 100,
    maximo: 3000,
    faixa: '10 a 300 kg',
  },
  cintura: {
    chave: 'cinturaDecimos',
    nome: 'Cintura',
    minimo: 200,
    maximo: 3000,
    faixa: '20 a 300 cm',
  },
  quadril: {
    chave: 'quadrilDecimos',
    nome: 'Quadril',
    minimo: 200,
    maximo: 3000,
    faixa: '20 a 300 cm',
  },
  braco: { chave: 'bracoDecimos', nome: 'Braço', minimo: 100, maximo: 1000, faixa: '10 a 100 cm' },
};

export const TAMANHO_MAXIMO_DAS_RESTRICOES = 500;

export class AvaliacaoInvalidaError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'AvaliacaoInvalidaError';
  }
}

function conferir(campo: CampoDeMedida, valor: number): number {
  const { nome, minimo, maximo, faixa } = LIMITES[campo];
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw new AvaliacaoInvalidaError(`${nome}: informe um valor de ${faixa}.`);
  }
  return valor;
}

/** Confere as faixas e os campos exigidos pela configuração; devolve as medidas completas. */
export function validarMedidas(
  informadas: MedidasInformadas,
  obrigatorios: readonly CampoDeMedida[],
): Medidas {
  const exigidos = new Set<CampoDeMedida>([...CAMPOS_SEMPRE_OBRIGATORIOS, ...obrigatorios]);
  const saida: Partial<Record<keyof Medidas, number | null>> = {};
  for (const campo of CAMPOS_DE_MEDIDA) {
    const { chave, nome } = LIMITES[campo];
    const valor = informadas[chave] ?? null;
    if (valor === null && exigidos.has(campo)) {
      throw new AvaliacaoInvalidaError(`${nome}: campo obrigatório.`);
    }
    saida[chave] = valor === null ? null : conferir(campo, valor);
  }
  const medidas = saida as unknown as Medidas;
  if (medidas.massaMagraDecimos !== null && medidas.massaMagraDecimos > medidas.pesoDecimos) {
    throw new AvaliacaoInvalidaError('Massa magra não pode passar do peso.');
  }
  return medidas;
}

export function normalizarRestricoes(texto: string | null | undefined): string | null {
  const limpo = (texto ?? '').trim();
  if (limpo.length > TAMANHO_MAXIMO_DAS_RESTRICOES) {
    throw new AvaliacaoInvalidaError(
      `Restrições: no máximo ${TAMANHO_MAXIMO_DAS_RESTRICOES} caracteres.`,
    );
  }
  return limpo === '' ? null : limpo;
}

/**
 * IMC em décimos (26,0 = 260): peso em kg sobre a altura em metros ao quadrado, com uma casa e o meio
 * para cima. Em inteiros: décimos de IMC = pesoDecimos × 10000 / alturaCm².
 */
export function imcEmDecimos(pesoDecimos: number, alturaCm: number): number {
  conferir('peso', pesoDecimos);
  conferir('altura', alturaCm);
  const quadrado = alturaCm * alturaCm;
  return Math.floor((2 * pesoDecimos * 10000 + quadrado) / (2 * quadrado));
}

/** Na lista, a avaliação passa de "Em dia" para "Vence em N dias" com até estes dias de prazo. */
export const JANELA_DE_VENCIMENTO_DIAS = 30;

export const SITUACOES_DA_AVALIACAO = ['em_dia', 'vence_em', 'refazer'] as const;
export type SituacaoDaAvaliacao = (typeof SITUACOES_DA_AVALIACAO)[number];

export interface Prazo {
  situacao: SituacaoDaAvaliacao;
  /** Só em `vence_em`: periodicidade menos os dias desde a avaliação. */
  venceEmDias: number | null;
}

export function prazoDaAvaliacao(
  data: DataCivil,
  hoje: DataCivil,
  periodicidadeDias: number,
): Prazo {
  const restam = periodicidadeDias - diasEntre(data, hoje);
  if (restam < 0) {
    return { situacao: 'refazer', venceEmDias: null };
  }
  return restam <= JANELA_DE_VENCIMENTO_DIAS
    ? { situacao: 'vence_em', venceEmDias: restam }
    : { situacao: 'em_dia', venceEmDias: null };
}

/** Dia em que o aluno é avisado: M dias antes do fim da periodicidade. */
export function diaDoAviso(
  data: DataCivil,
  periodicidadeDias: number,
  avisoAntesDias: number,
): DataCivil {
  return somarDias(data, periodicidadeDias - avisoAntesDias);
}

export interface Variacoes {
  pesoDecimos: number | null;
  gorduraDecimos: number | null;
  massaMagraDecimos: number | null;
}

const diferenca = (atual: number | null, anterior: number | null | undefined): number | null =>
  atual === null || anterior === null || anterior === undefined ? null : atual - anterior;

/** Quanto mudou desde a avaliação anterior; nulo sem anterior ou sem a medida em uma das duas. */
export function variacoes(atual: Medidas, anterior: Medidas | null): Variacoes {
  return {
    pesoDecimos: diferenca(atual.pesoDecimos, anterior?.pesoDecimos),
    gorduraDecimos: diferenca(atual.gorduraDecimos, anterior?.gorduraDecimos),
    massaMagraDecimos: diferenca(atual.massaMagraDecimos, anterior?.massaMagraDecimos),
  };
}

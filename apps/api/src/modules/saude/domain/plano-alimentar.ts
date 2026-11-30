// Plano alimentar (T30b): objetivo, calorias e orientações são dado de saúde. TypeScript puro.

export const SITUACOES_DO_PLANO = ['ativo', 'revisar', 'arquivado'] as const;
export type SituacaoDoPlano = (typeof SITUACOES_DO_PLANO)[number];
/** As que a equipe escolhe; "arquivado" é o plano trocado por outro. */
export const SITUACOES_ESCOLHIDAS = ['ativo', 'revisar'] as const;
export type SituacaoEscolhida = (typeof SITUACOES_ESCOLHIDAS)[number];

export const LIMITES_DO_PLANO = {
  objetivo: 60,
  orientacoes: 4000,
  kcalMinimo: 500,
  kcalMaximo: 8000,
} as const;

export class PlanoAlimentarInvalidoError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'PlanoAlimentarInvalidoError';
  }
}

export interface ConteudoDoPlano {
  objetivo: string;
  kcal: number;
  orientacoes: string | null;
}

export function validarPlano(entrada: {
  objetivo: string;
  kcal: number;
  orientacoes?: string | null;
}): ConteudoDoPlano {
  const objetivo = entrada.objetivo.trim();
  if (objetivo.length < 2 || objetivo.length > LIMITES_DO_PLANO.objetivo) {
    throw new PlanoAlimentarInvalidoError(
      `Informe o objetivo (de 2 a ${LIMITES_DO_PLANO.objetivo} letras).`,
    );
  }
  const { kcalMinimo, kcalMaximo } = LIMITES_DO_PLANO;
  if (!Number.isInteger(entrada.kcal) || entrada.kcal < kcalMinimo || entrada.kcal > kcalMaximo) {
    throw new PlanoAlimentarInvalidoError(`Calorias: use de ${kcalMinimo} a ${kcalMaximo} kcal.`);
  }
  const orientacoes = entrada.orientacoes?.trim() || null;
  if (orientacoes !== null && orientacoes.length > LIMITES_DO_PLANO.orientacoes) {
    throw new PlanoAlimentarInvalidoError(
      `As orientações vão até ${LIMITES_DO_PLANO.orientacoes} letras.`,
    );
  }
  return { objetivo, kcal: entrada.kcal, orientacoes };
}

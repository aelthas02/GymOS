import type { StepItem } from '@gymos/ui';

export const TOTAL_DE_PASSOS = 5;

export const PASSOS: readonly StepItem[] = [
  { label: 'Identidade visual' },
  { label: 'Planos' },
  { label: 'Equipe' },
  { label: 'Catraca' },
  { label: 'Importar alunos' },
];

export const ROTA_DE_TUDO_PRONTO = '/primeiros-passos/fim';

export function rotaDoPasso(passo: number): string {
  return `/primeiros-passos/${passo}`;
}

/** Depois do passo: o seguinte, ou "Tudo pronto" depois do último. */
export function proximoDestino(passo: number): string {
  return passo < TOTAL_DE_PASSOS ? rotaDoPasso(passo + 1) : ROTA_DE_TUDO_PRONTO;
}

/** Onde retomar a partir do passo salvo no servidor. */
export function destinoDeRetomada(passoAtual: number): string {
  return passoAtual > TOTAL_DE_PASSOS ? ROTA_DE_TUDO_PRONTO : rotaDoPasso(Math.max(1, passoAtual));
}

/** A barra "Seu progresso" das telas: 10% no passo 1, 90% no passo 5. */
export function larguraDoProgresso(passo: number): number {
  return passo * 20 - 10;
}

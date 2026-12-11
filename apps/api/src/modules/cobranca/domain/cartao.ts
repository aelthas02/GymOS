import type { DataCivil } from '../../platform/domain/relogio';

// Cartão de crédito no app (E5): parcelamento e validade do cartão salvo.

/** Cada parcela no cartão vale pelo menos R$ 10,00. */
export const PARCELA_MINIMA_CENTAVOS = 1000;

/** Pacote de personal pelo app: até 3x (decisão do E5; a loja tem o máximo na configuração). */
export const MAXIMO_DE_PARCELAS_DO_PERSONAL = 3;

/** Quantas parcelas o valor admite, até o máximo (1 = à vista). A mensalidade é sempre 1x. */
export function parcelasPermitidas(valorCentavos: number, maximo: number): number {
  return Math.max(1, Math.min(maximo, Math.floor(valorCentavos / PARCELA_MINIMA_CENTAVOS)));
}

/** Cartões salvos por aluno no app. */
export const MAXIMO_DE_CARTOES_SALVOS = 5;

/** O cartão vale até o último dia do mês da validade. */
export function cartaoVencido(
  cartao: { validadeMes: number; validadeAno: number },
  hoje: DataCivil,
): boolean {
  const [ano = 0, mes = 0] = hoje.split('-').map(Number);
  return cartao.validadeAno < ano || (cartao.validadeAno === ano && cartao.validadeMes < mes);
}

/** Recusa do provedor (cartão inválido, vencido ou negado pelo emissor): vira 409 com o motivo. */
export class CartaoRecusadoError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'CartaoRecusadoError';
  }
}

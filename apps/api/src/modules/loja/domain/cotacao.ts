import { aplicarAliquota, centavos, pontosBase } from '@gymos/shared-money';
import { DadosDaLojaInvalidosError, disponivelDe, type Produto } from './catalogo';
import type { ConfiguracaoDaLoja } from './configuracao';

// Cotação do carrinho: o único lugar que calcula preço, desconto e total. O app só exibe.

export const MAXIMO_DE_ITENS = 30;
export const QUANTIDADE_MAXIMA = 99;

export interface ItemDoCarrinho {
  produtoId: string;
  quantidade: number;
}

export const TIPOS_DE_DESCONTO = ['plano_anual', 'primeira_compra'] as const;
export type TipoDeDesconto = (typeof TIPOS_DE_DESCONTO)[number];

export interface Desconto {
  tipo: TipoDeDesconto;
  pontosBase: number;
}

export interface Beneficios {
  temPlanoAnual: boolean;
  ehPrimeiraCompra: boolean;
}

/** Os descontos não se somam: vale o maior que o aluno tem direito. */
export function descontoDoAluno(
  config: ConfiguracaoDaLoja,
  beneficios: Beneficios,
): Desconto | null {
  const candidatos: Desconto[] = [];
  if (beneficios.temPlanoAnual) {
    candidatos.push({ tipo: 'plano_anual', pontosBase: config.descontoPlanoAnualPontosBase });
  }
  if (beneficios.ehPrimeiraCompra && config.cupomPrimeiraCompra) {
    candidatos.push({ tipo: 'primeira_compra', pontosBase: config.cupomPrimeiraCompraPontosBase });
  }
  return candidatos.reduce<Desconto | null>(
    (maior, atual) => (atual.pontosBase > (maior?.pontosBase ?? 0) ? atual : maior),
    null,
  );
}

/** O preço unitário com o desconto já aplicado e arredondado (T08): R$ 12,35 com 10% é R$ 11,12. */
export function precoComDesconto(precoCentavos: number, desconto: Desconto | null): number {
  return desconto
    ? aplicarAliquota(centavos(precoCentavos), pontosBase(10_000 - desconto.pontosBase))
    : precoCentavos;
}

export interface ItemCotado {
  produtoId: string;
  nome: string;
  quantidade: number;
  precoUnitarioCentavos: number;
  precoComDescontoCentavos: number;
  totalCentavos: number;
  /** Falso quando a venda sem estoque está bloqueada e a quantidade não cabe. */
  temEstoque: boolean;
}

export interface Cotacao {
  itens: ItemCotado[];
  subtotalCentavos: number;
  descontoCentavos: number;
  totalCentavos: number;
  desconto: Desconto | null;
}

/** Junta o produto repetido e confere os limites do carrinho. */
export function agruparCarrinho(itens: readonly ItemDoCarrinho[]): ItemDoCarrinho[] {
  if (itens.length === 0) {
    throw new DadosDaLojaInvalidosError('O carrinho está vazio.');
  }
  const somados = new Map<string, number>();
  for (const { produtoId, quantidade } of itens) {
    if (!Number.isSafeInteger(quantidade) || quantidade < 1) {
      throw new DadosDaLojaInvalidosError('A quantidade começa em 1.');
    }
    somados.set(produtoId, (somados.get(produtoId) ?? 0) + quantidade);
  }
  if (somados.size > MAXIMO_DE_ITENS || [...somados.values()].some((q) => q > QUANTIDADE_MAXIMA)) {
    throw new DadosDaLojaInvalidosError('O carrinho passou do limite.');
  }
  return [...somados].map(([produtoId, quantidade]) => ({ produtoId, quantidade }));
}

/** O total é a soma dos itens, cada um com o preço unitário já descontado vezes a quantidade. */
export function cotar(
  itens: readonly { produto: Produto; quantidade: number }[],
  desconto: Desconto | null,
  bloquearSemEstoque: boolean,
): Cotacao {
  const cotados = itens.map(({ produto, quantidade }): ItemCotado => {
    const unitario = precoComDesconto(produto.precoCentavos, desconto);
    return {
      produtoId: produto.id,
      nome: produto.nome,
      quantidade,
      precoUnitarioCentavos: produto.precoCentavos,
      precoComDescontoCentavos: unitario,
      totalCentavos: unitario * quantidade,
      temEstoque: !bloquearSemEstoque || disponivelDe(produto) >= quantidade,
    };
  });
  const subtotalCentavos = cotados.reduce(
    (soma, item) => soma + item.precoUnitarioCentavos * item.quantidade,
    0,
  );
  const totalCentavos = cotados.reduce((soma, item) => soma + item.totalCentavos, 0);
  return {
    itens: cotados,
    subtotalCentavos,
    descontoCentavos: subtotalCentavos - totalCentavos,
    totalCentavos,
    desconto,
  };
}

import { DadosDaLojaInvalidosError, ESTOQUE_MAXIMO } from './catalogo';

// Regras da Loja (LojaConfig.html). Percentuais em pontos-base.

export const ORDENACOES_DA_VITRINE = ['mais_vendidos', 'nome', 'menor_preco'] as const;
export type OrdenacaoDaVitrine = (typeof ORDENACOES_DA_VITRINE)[number];

export interface ConfiguracaoDaLoja {
  pix: boolean;
  cartao: boolean;
  cartaoParcelasMax: number;
  pagarNoBalcao: boolean;
  /** 1.000 são 10%; zero desliga. */
  descontoPlanoAnualPontosBase: number;
  cupomPrimeiraCompra: boolean;
  /** A tela só liga e desliga o cupom; o percentual não tem campo nela. */
  cupomPrimeiraCompraPontosBase: number;
  estoqueMinimoPadrao: number;
  avisarEstoqueBaixo: boolean;
  bloquearVendaSemEstoque: boolean;
  retiradaNoBalcao: boolean;
  entregaNaAcademia: boolean;
  prazoDeRetiradaDias: number;
  ordenacaoDaVitrine: OrdenacaoDaVitrine;
  mostrarSemEstoque: boolean;
  emitirNfce: boolean;
}

export const CONFIGURACAO_PADRAO_DA_LOJA: Readonly<ConfiguracaoDaLoja> = {
  pix: true,
  cartao: true,
  cartaoParcelasMax: 3,
  pagarNoBalcao: false,
  descontoPlanoAnualPontosBase: 1000,
  cupomPrimeiraCompra: true,
  cupomPrimeiraCompraPontosBase: 500,
  estoqueMinimoPadrao: 5,
  avisarEstoqueBaixo: true,
  bloquearVendaSemEstoque: true,
  retiradaNoBalcao: true,
  entregaNaAcademia: false,
  prazoDeRetiradaDias: 3,
  ordenacaoDaVitrine: 'mais_vendidos',
  mostrarSemEstoque: false,
  emitirNfce: true,
};

export const LIMITES_DA_CONFIGURACAO_DA_LOJA = {
  cartaoParcelasMax: [1, 12],
  descontoPlanoAnualPontosBase: [0, 9000],
  cupomPrimeiraCompraPontosBase: [0, 9000],
  estoqueMinimoPadrao: [0, ESTOQUE_MAXIMO],
  prazoDeRetiradaDias: [1, 60],
} as const;

export function validarConfiguracaoDaLoja(config: ConfiguracaoDaLoja): ConfiguracaoDaLoja {
  for (const [campo, [minimo, maximo]] of Object.entries(LIMITES_DA_CONFIGURACAO_DA_LOJA)) {
    const valor = config[campo as keyof typeof LIMITES_DA_CONFIGURACAO_DA_LOJA];
    if (!Number.isSafeInteger(valor) || valor < minimo || valor > maximo) {
      throw new DadosDaLojaInvalidosError(`${campo} vai de ${minimo} a ${maximo}.`);
    }
  }
  if (!config.pix && !config.cartao && !config.pagarNoBalcao) {
    throw new DadosDaLojaInvalidosError('Deixe ao menos uma forma de pagamento ligada.');
  }
  if (!config.retiradaNoBalcao && !config.entregaNaAcademia) {
    throw new DadosDaLojaInvalidosError('Deixe a retirada ou a entrega ligada.');
  }
  return config;
}

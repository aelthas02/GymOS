export class NaoEncontradoError extends Error {
  constructor(o: string) {
    super(`${o} não encontrado.`);
    this.name = 'NaoEncontradoError';
  }
}

export class ConflitoError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'ConflitoError';
  }
}

export const MOTIVOS_DE_RECUSA = [
  'sem_estoque',
  'produto_indisponivel',
  'forma_nao_aceita',
  'entrega_nao_aceita',
  'pedidos_em_aberto',
  'cartao_recusado',
  'parcelas_invalidas',
] as const;
export type MotivoDeRecusa = (typeof MOTIVOS_DE_RECUSA)[number];

const TEXTOS: Readonly<Record<MotivoDeRecusa, string>> = {
  sem_estoque: 'Sem estoque.',
  produto_indisponivel: 'Um produto do carrinho não está mais disponível.',
  forma_nao_aceita: 'Esta forma de pagamento não está disponível.',
  entrega_nao_aceita: 'Esta forma de entrega não está disponível.',
  pedidos_em_aberto: 'Você já tem pedidos aguardando pagamento. Pague ou espere o prazo.',
  cartao_recusado: 'Cartão recusado. Tente outro cartão ou outra forma de pagamento.',
  parcelas_invalidas: 'Este valor não pode ser parcelado assim.',
};

/** A compra recusada: 409 com o `motivo`. */
export class CompraRecusadaError extends Error {
  constructor(
    readonly motivo: MotivoDeRecusa,
    detalhe?: string,
  ) {
    super(detalhe ?? TEXTOS[motivo]);
    this.name = 'CompraRecusadaError';
  }
}

/** Categoria com produtos: a exclusão só passa com a categoria que os recebe. */
export class CategoriaComProdutosError extends Error {
  constructor(readonly produtos: number) {
    super(
      `A categoria tem ${produtos} ${produtos === 1 ? 'produto' : 'produtos'}: escolha para onde ${produtos === 1 ? 'ele vai' : 'eles vão'}.`,
    );
    this.name = 'CategoriaComProdutosError';
  }
}

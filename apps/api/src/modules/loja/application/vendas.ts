import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { type Cobranca } from '../../cobranca/application/portas';
import { Pagamentos } from '../../cobranca/application/pagamentos';
import { CartaoRecusadoError, parcelasPermitidas } from '../../cobranca/domain/cartao';
import { Relogio } from '../../platform/domain/relogio';
import { type Categoria, disponivelDe, type Produto } from '../domain/catalogo';
import type { ConfiguracaoDaLoja } from '../domain/configuracao';
import {
  agruparCarrinho,
  type Cotacao,
  cotar,
  type Desconto,
  descontoDoAluno,
  type ItemCotado,
  type ItemDoCarrinho,
  precoComDesconto,
} from '../domain/cotacao';
import {
  type Entrega,
  expiracaoDaReserva,
  type FormaDoPedido,
  type ItemDoPedido,
  MAXIMO_DE_PEDIDOS_PENDENTES,
  type Pedido,
  prazoDeRetirada,
} from '../domain/pedido';
import { AvisosDaLoja } from './avisos';
import { CatalogoDaLoja } from './catalogo';
import { CompraRecusadaError, NaoEncontradoError } from './erros';
import {
  AlunosDaLoja,
  RepositorioDeCategorias,
  RepositorioDeConfiguracaoDaLoja,
  RepositorioDeMovimentos,
  RepositorioDePedidos,
  RepositorioDeProdutos,
} from './portas';

export interface FormasAceitas {
  pix: boolean;
  cartao: boolean;
  cartaoParcelasMax: number;
  pagarNoBalcao: boolean;
  retiradaNoBalcao: boolean;
  entregaNaAcademia: boolean;
  prazoDeRetiradaDias: number;
}

export interface ProdutoDaVitrine {
  id: string;
  categoriaId: string;
  nome: string;
  descricao: string;
  precoCentavos: number;
  precoComDescontoCentavos: number;
  disponivel: boolean;
  fotoUrl: string | null;
}

export interface Vitrine {
  categorias: Array<Pick<Categoria, 'id' | 'nome' | 'cor'> & { produtos: ProdutoDaVitrine[] }>;
  desconto: Desconto | null;
  formas: FormasAceitas;
}

export interface PedidoDeCompra {
  itens: ItemDoCarrinho[];
  entrega: Entrega;
  forma: FormaDoPedido;
  /** Só no cartão (E5): o cartão salvo e as parcelas (1 = à vista). */
  cartaoId?: string;
  parcelas?: number;
}

export interface PedidoNoApp {
  pedido: Pedido;
  /** Só enquanto o PIX pode ser pago. */
  pix: { copiaECola: string; qrCode: string; expiraEm: Date } | null;
}

const itemDoPedido = (item: ItemCotado): ItemDoPedido => ({
  produtoId: item.produtoId,
  nome: item.nome,
  quantidade: item.quantidade,
  precoUnitarioCentavos: item.precoUnitarioCentavos,
  precoComDescontoCentavos: item.precoComDescontoCentavos,
  totalCentavos: item.totalCentavos,
});

const formasDe = (config: ConfiguracaoDaLoja): FormasAceitas => ({
  pix: config.pix,
  cartao: config.cartao,
  cartaoParcelasMax: config.cartaoParcelasMax,
  pagarNoBalcao: config.pagarNoBalcao,
  retiradaNoBalcao: config.retiradaNoBalcao,
  entregaNaAcademia: config.entregaNaAcademia,
  prazoDeRetiradaDias: config.prazoDeRetiradaDias,
});

/**
 * A loja do aluno (endpoints do app, T34): vitrine, cotação e checkout. O preço, o desconto e o total
 * são sempre calculados aqui; o app só manda o que quer e quantos.
 */
@Injectable()
export class VendasDaLoja {
  constructor(
    private readonly categorias: RepositorioDeCategorias,
    private readonly produtos: RepositorioDeProdutos,
    private readonly movimentos: RepositorioDeMovimentos,
    private readonly pedidos: RepositorioDePedidos,
    private readonly configuracoes: RepositorioDeConfiguracaoDaLoja,
    private readonly alunos: AlunosDaLoja,
    private readonly catalogo: CatalogoDaLoja,
    private readonly pagamentos: Pagamentos,
    private readonly avisos: AvisosDaLoja,
    private readonly relogio: Relogio,
  ) {}

  async vitrine(alunoId: string, categoriaId?: string): Promise<Vitrine> {
    const config = await this.configuracoes.obter();
    const desconto = await this.descontoDe(alunoId, config);
    const vendidos = await this.movimentos.vendidosPorProduto();
    const ordenar = (a: Produto, b: Produto): number => {
      if (config.ordenacaoDaVitrine === 'menor_preco') {
        return a.precoCentavos - b.precoCentavos || a.nome.localeCompare(b.nome, 'pt-BR');
      }
      if (config.ordenacaoDaVitrine === 'mais_vendidos') {
        return (
          (vendidos.get(b.id) ?? 0) - (vendidos.get(a.id) ?? 0) ||
          a.nome.localeCompare(b.nome, 'pt-BR')
        );
      }
      return a.nome.localeCompare(b.nome, 'pt-BR');
    };
    const esgotado = (produto: Produto): boolean =>
      config.bloquearVendaSemEstoque && disponivelDe(produto) <= 0;
    const visiveis = (await this.produtos.todos())
      .filter((p) => p.ativo && p.apareceNoApp && (config.mostrarSemEstoque || !esgotado(p)))
      .sort(ordenar);
    const categorias = (await this.categorias.listar()).filter(
      (c) => c.ativa && (categoriaId === undefined || c.id === categoriaId),
    );
    const resultado = await Promise.all(
      categorias.map(async ({ id, nome, cor }) => ({
        id,
        nome,
        cor,
        produtos: await Promise.all(
          visiveis
            .filter((produto) => produto.categoriaId === id)
            .map(async (produto) => ({
              id: produto.id,
              categoriaId: id,
              nome: produto.nome,
              descricao: produto.descricao,
              precoCentavos: produto.precoCentavos,
              precoComDescontoCentavos: precoComDesconto(produto.precoCentavos, desconto),
              disponivel: !esgotado(produto),
              fotoUrl: await this.catalogo.fotoUrl(produto.fotoChave),
            })),
        ),
      })),
    );
    return {
      categorias: resultado.filter((categoria) => categoria.produtos.length > 0),
      desconto,
      formas: formasDe(config),
    };
  }

  async cotacao(
    alunoId: string,
    itens: ItemDoCarrinho[],
  ): Promise<Cotacao & { formas: FormasAceitas; podeFinalizar: boolean }> {
    const config = await this.configuracoes.obter();
    const cotacao = await this.cotarCarrinho(alunoId, itens, config);
    return {
      ...cotacao,
      formas: formasDe(config),
      podeFinalizar: cotacao.itens.every((item) => item.temEstoque),
    };
  }

  /**
   * Checkout: cota de novo, reserva o estoque (15 min no PIX) e gera a cobrança, tudo na mesma
   * transação. A reserva é uma instrução condicional por produto, em ordem fixa (sem deadlock): com
   * uma unidade e dois checkouts juntos, o segundo espera o primeiro e é recusado.
   */
  async finalizar(alunoId: string, compra: PedidoDeCompra): Promise<PedidoNoApp> {
    const config = await this.configuracoes.obter();
    const pix = compra.forma === 'pix';
    const cartao = compra.forma === 'cartao';
    const aceita = pix ? config.pix : cartao ? config.cartao : config.pagarNoBalcao;
    if (!aceita || (cartao && !compra.cartaoId)) {
      throw new CompraRecusadaError('forma_nao_aceita');
    }
    const retirada = compra.entrega === 'retirada';
    // Quem paga no balcão paga ao retirar; a entrega é só para o pago pelo app.
    if (retirada ? !config.retiradaNoBalcao : !config.entregaNaAcademia || !(pix || cartao)) {
      throw new CompraRecusadaError('entrega_nao_aceita');
    }
    await this.pedidos.travarAluno(alunoId);
    const emAberto = (await this.pedidos.doAluno(alunoId)).filter(
      (pedido) =>
        pedido.situacao === 'pagamento_pendente' ||
        (pedido.situacao === 'aguardando_retirada' && pedido.pagamentoId === null),
    );
    if (emAberto.length >= MAXIMO_DE_PEDIDOS_PENDENTES) {
      throw new CompraRecusadaError('pedidos_em_aberto');
    }
    const cotacao = await this.cotarCarrinho(alunoId, compra.itens, config);
    if (cotacao.totalCentavos < 1) {
      throw new CompraRecusadaError('produto_indisponivel');
    }
    for (const item of [...cotacao.itens].sort((a, b) => a.produtoId.localeCompare(b.produtoId))) {
      const reservou = await this.produtos.reservar(
        item.produtoId,
        item.quantidade,
        config.bloquearVendaSemEstoque,
      );
      if (!reservou) {
        throw new CompraRecusadaError('sem_estoque', `Sem estoque: ${item.nome}.`);
      }
    }
    const agora = this.relogio.agora();
    const numero = await this.configuracoes.proximoNumero();
    let cobranca: Cobranca | null = null;
    if (pix) {
      cobranca = await this.pagamentos.criarCobrancaAvulsa({
        alunoId,
        origem: 'loja',
        forma: 'pix',
        valorCentavos: cotacao.totalCentavos,
        descricao: `Pedido #${numero} da loja`,
      });
    } else if (cartao) {
      cobranca = await this.cobrarNoCartao(alunoId, compra, cotacao.totalCentavos, numero, config);
    }
    const pedido = await this.pedidos.criar({
      id: randomUUID(),
      numero,
      alunoId,
      itens: cotacao.itens.map(itemDoPedido),
      subtotalCentavos: cotacao.subtotalCentavos,
      descontoCentavos: cotacao.descontoCentavos,
      totalCentavos: cotacao.totalCentavos,
      desconto: cotacao.desconto?.tipo ?? null,
      entrega: compra.entrega,
      forma: compra.forma,
      // O cartão aprovado também espera o PagamentoConfirmado: o consumidor dá a baixa da reserva.
      situacao: pix || cartao ? 'pagamento_pendente' : 'aguardando_retirada',
      motivoDoCancelamento: null,
      reservaAtiva: true,
      reservaExpiraEm: pix || cartao ? expiracaoDaReserva(agora) : null,
      cobrancaId: cobranca?.id ?? null,
      pagamentoId: null,
      pagoEm: null,
      retirarAte: pix || cartao ? null : prazoDeRetirada(agora, config.prazoDeRetiradaDias),
      entregueEm: null,
      canceladoEm: null,
      criadoEm: agora,
    });
    if (!pix && !cartao) {
      await this.avisos.pedidoPronto(pedido);
    }
    return this.noApp(pedido, cobranca?.dados);
  }

  /**
   * Cobra o pedido no cartão salvo (E5), depois da reserva: recusado, a compra é recusada e a
   * transação desfaz a reserva.
   */
  private async cobrarNoCartao(
    alunoId: string,
    compra: PedidoDeCompra,
    totalCentavos: number,
    numero: number,
    config: ConfiguracaoDaLoja,
  ): Promise<Cobranca> {
    const parcelas = compra.parcelas ?? 1;
    if (parcelas > parcelasPermitidas(totalCentavos, config.cartaoParcelasMax)) {
      throw new CompraRecusadaError('parcelas_invalidas');
    }
    try {
      const { cobranca } = await this.pagamentos.cobrarNoCartao({
        alunoId,
        cartaoId: compra.cartaoId as string,
        parcelas,
        valorCentavos: totalCentavos,
        descricao: `Pedido #${numero} da loja`,
        origem: 'loja',
      });
      return cobranca;
    } catch (erro) {
      if (erro instanceof CartaoRecusadoError) {
        throw new CompraRecusadaError('cartao_recusado', erro.message);
      }
      throw erro;
    }
  }

  async meusPedidos(alunoId: string): Promise<PedidoNoApp[]> {
    return Promise.all((await this.pedidos.doAluno(alunoId)).map((pedido) => this.noApp(pedido)));
  }

  async meuPedido(alunoId: string, id: string): Promise<PedidoNoApp> {
    const pedido = await this.pedidos.porId(id);
    if (!pedido || pedido.alunoId !== alunoId) {
      throw new NaoEncontradoError('Pedido');
    }
    return this.noApp(pedido);
  }

  private async noApp(
    pedido: Pedido,
    dados?: { pixCopiaECola?: string; pixQrCode?: string },
  ): Promise<PedidoNoApp> {
    const pagavel =
      pedido.situacao === 'pagamento_pendente' &&
      pedido.reservaExpiraEm !== null &&
      pedido.reservaExpiraEm.getTime() > this.relogio.agora().getTime();
    if (!pagavel || !pedido.cobrancaId) {
      return { pedido, pix: null };
    }
    const daCobranca = dados ?? (await this.pagamentos.cobranca(pedido.cobrancaId))?.dados;
    const copiaECola = daCobranca?.pixCopiaECola;
    return {
      pedido,
      pix: copiaECola
        ? {
            copiaECola,
            qrCode: daCobranca?.pixQrCode ?? copiaECola,
            expiraEm: pedido.reservaExpiraEm as Date,
          }
        : null,
    };
  }

  private async cotarCarrinho(
    alunoId: string,
    itens: ItemDoCarrinho[],
    config: ConfiguracaoDaLoja,
  ): Promise<Cotacao> {
    const carrinho = agruparCarrinho(itens);
    const produtos = new Map(
      (await this.produtos.porIds(carrinho.map((item) => item.produtoId))).map((p) => [p.id, p]),
    );
    const ativas = new Set(
      (await this.categorias.listar()).filter((c) => c.ativa).map((c) => c.id),
    );
    const doCarrinho = carrinho.map(({ produtoId, quantidade }) => {
      const produto = produtos.get(produtoId);
      if (!produto?.ativo || !produto.apareceNoApp || !ativas.has(produto.categoriaId)) {
        throw new CompraRecusadaError('produto_indisponivel');
      }
      return { produto, quantidade };
    });
    return cotar(
      doCarrinho,
      await this.descontoDe(alunoId, config),
      config.bloquearVendaSemEstoque,
    );
  }

  private async descontoDe(alunoId: string, config: ConfiguracaoDaLoja): Promise<Desconto | null> {
    return descontoDoAluno(config, {
      temPlanoAnual: await this.alunos.temPlanoAnual(alunoId),
      // Pedido em aberto também conta: o cupom não vale para dois pedidos ao mesmo tempo.
      ehPrimeiraCompra: (await this.pedidos.doAluno(alunoId)).every(
        (pedido) => pedido.situacao === 'cancelado',
      ),
    });
  }
}

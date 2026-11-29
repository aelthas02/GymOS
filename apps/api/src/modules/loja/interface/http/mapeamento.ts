import type { ProdutoDoPainel } from '../../application/catalogo';
import type { PedidoDoPainel } from '../../application/pedidos';
import type { PedidoNoApp } from '../../application/vendas';
import { type Pedido, resumoDosItens } from '../../domain/pedido';
import type { PedidoDoPainelDto, PedidoDto, PedidoNoAppDto, ProdutoDto } from './dto';

export const produtoDto = (produto: ProdutoDoPainel): ProdutoDto => ({
  id: produto.id,
  nome: produto.nome,
  categoriaId: produto.categoriaId,
  categoriaNome: produto.categoriaNome,
  cor: produto.cor,
  sku: produto.sku,
  precoCentavos: produto.precoCentavos,
  custoCentavos: produto.custoCentavos,
  estoque: produto.estoque,
  reservado: produto.reservado,
  estoqueMinimo: produto.estoqueMinimo,
  descricao: produto.descricao,
  fotoChave: produto.fotoChave,
  fotoUrl: produto.fotoUrl,
  apareceNoApp: produto.apareceNoApp,
  avisarEstoqueBaixo: produto.avisarEstoqueBaixo,
  ativo: produto.ativo,
  situacao: produto.situacao,
});

const pedidoDto = (pedido: Pedido): PedidoDto => ({
  id: pedido.id,
  numero: pedido.numero,
  itens: pedido.itens,
  subtotalCentavos: pedido.subtotalCentavos,
  descontoCentavos: pedido.descontoCentavos,
  totalCentavos: pedido.totalCentavos,
  desconto: pedido.desconto,
  entrega: pedido.entrega,
  forma: pedido.forma,
  situacao: pedido.situacao,
  motivoDoCancelamento: pedido.motivoDoCancelamento,
  criadoEm: pedido.criadoEm.toISOString(),
  pagoEm: pedido.pagoEm?.toISOString() ?? null,
  retirarAte: pedido.retirarAte?.toISOString() ?? null,
  entregueEm: pedido.entregueEm?.toISOString() ?? null,
  canceladoEm: pedido.canceladoEm?.toISOString() ?? null,
});

export const pedidoDoPainelDto = (pedido: PedidoDoPainel): PedidoDoPainelDto => ({
  ...pedidoDto(pedido),
  alunoNome: pedido.alunoNome,
  resumo: resumoDosItens(pedido.itens),
  pago: pedido.pagamentoId !== null,
  nota: pedido.nota,
});

export const pedidoNoAppDto = ({ pedido, pix }: PedidoNoApp): PedidoNoAppDto => ({
  ...pedidoDto(pedido),
  pix: pix && { ...pix, expiraEm: pix.expiraEm.toISOString() },
});

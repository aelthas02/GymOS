import type { Schemas } from '@gymos/api-contracts';

export type Produto = Schemas['ProdutoDto'];
export type PaginaDeProdutos = Schemas['PaginaDeProdutosDto'];
export type NovoProduto = Schemas['NovoProdutoDto'];
export type EdicaoDoProduto = Schemas['EdicaoDoProdutoDto'];
export type Categoria = Schemas['CategoriaComContagemDto'];
export type DadosDaCategoria = Schemas['DadosDaCategoriaDto'];
export type CorDeCategoria = Categoria['cor'];
export type PedidoDoPainel = Schemas['PedidoDoPainelDto'];
export type ResumoDaLoja = Schemas['ResumoDaLojaDto'];
export type RegrasDaLoja = Schemas['ConfiguracaoDaLojaDto'];
export type FormaDoBalcao = NonNullable<Schemas['EntregaDoPedidoDto']['formaDoPagamento']>;

export type EstadoDaTela = 'carregando' | 'pronto' | 'erro' | 'sem-permissao';

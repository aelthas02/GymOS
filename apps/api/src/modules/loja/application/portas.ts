import type { Categoria, DadosDaCategoria, DadosDoProduto, Produto } from '../domain/catalogo';
import type { ConfiguracaoDaLoja } from '../domain/configuracao';
import type { Pedido, SituacaoDoPedido } from '../domain/pedido';

// Portas da Loja. Os repositórios rodam no contexto do tenant (RLS).

export abstract class RepositorioDeCategorias {
  /** Na ordem da vitrine. */
  abstract listar(): Promise<Categoria[]>;
  abstract porId(id: string): Promise<Categoria | null>;
  abstract porNome(nome: string): Promise<Categoria | null>;
  abstract criar(dados: DadosDaCategoria): Promise<Categoria>;
  abstract atualizar(id: string, dados: DadosDaCategoria): Promise<Categoria>;
  abstract definirPosicoes(posicoes: readonly { id: string; posicao: number }[]): Promise<void>;
  abstract excluir(id: string): Promise<void>;
}

export interface FiltroDeProdutos {
  busca?: string;
  categoriaId?: string;
}

export interface PaginaDeProdutos {
  itens: Produto[];
  proximoCursor: string | null;
}

export interface NovoProduto extends DadosDoProduto {
  estoque: number;
  criadoEm: Date;
}

/**
 * O estoque só muda por estas operações atômicas (uma instrução com a condição no `WHERE`): duas
 * vendas ao mesmo tempo se enfileiram na linha do produto, e a segunda reavalia a condição.
 */
export abstract class RepositorioDeProdutos {
  /** Na ordem do cadastro. */
  abstract todos(): Promise<Produto[]>;
  abstract porId(id: string): Promise<Produto | null>;
  abstract porIds(ids: readonly string[]): Promise<Produto[]>;
  abstract porSku(sku: string): Promise<Produto | null>;
  abstract listar(
    filtro: FiltroDeProdutos,
    paginacao: { limite: number; cursor?: string },
  ): Promise<PaginaDeProdutos>;
  abstract contar(): Promise<number>;
  abstract contarPorCategoria(): Promise<Map<string, number>>;
  abstract criar(produto: NovoProduto): Promise<Produto>;
  /** Não toca no estoque nem na reserva. */
  abstract atualizar(id: string, dados: DadosDoProduto): Promise<Produto>;
  abstract moverDeCategoria(de: string, para: string): Promise<number>;
  /** Ajuste manual: só grava se o estoque ainda for o `esperado`. */
  abstract ajustarEstoque(id: string, esperado: number, novo: number): Promise<boolean>;
  /** Com `bloquear`, falso quando não há unidades livres. */
  abstract reservar(id: string, quantidade: number, bloquear: boolean): Promise<boolean>;
  abstract liberar(id: string, quantidade: number): Promise<void>;
  /** A reserva vira baixa; devolve o estoque que ficou. */
  abstract baixarReserva(id: string, quantidade: number): Promise<number>;
  /** Baixa sem reserva (pagamento depois de a reserva vencer): `null` se não há unidades livres. */
  abstract baixarSemReserva(
    id: string,
    quantidade: number,
    bloquear: boolean,
  ): Promise<number | null>;
  /** Volta à prateleira; devolve o estoque que ficou. */
  abstract devolver(id: string, quantidade: number): Promise<number>;
}

export const TIPOS_DE_MOVIMENTO = ['entrada_inicial', 'ajuste', 'venda', 'devolucao'] as const;
export type TipoDeMovimento = (typeof TIPOS_DE_MOVIMENTO)[number];

export interface MovimentoDeEstoque {
  produtoId: string;
  tipo: TipoDeMovimento;
  /** Com sinal: negativo é saída. */
  quantidade: number;
  estoqueDepois: number;
  pedidoId: string | null;
  usuarioId: string | null;
  ocorridoEm: Date;
}

export abstract class RepositorioDeMovimentos {
  abstract registrar(movimento: MovimentoDeEstoque): Promise<void>;
  /** Do mais antigo ao mais recente. */
  abstract doProduto(produtoId: string): Promise<MovimentoDeEstoque[]>;
  /** Vendas menos devoluções, para "Mais vendidos". */
  abstract vendidosPorProduto(): Promise<Map<string, number>>;
}

export type NovoPedido = Omit<Pedido, 'id'> & { id?: string };
export type CamposDoPedido = Partial<
  Pick<
    Pedido,
    | 'situacao'
    | 'motivoDoCancelamento'
    | 'reservaAtiva'
    | 'cobrancaId'
    | 'pagamentoId'
    | 'pagoEm'
    | 'retirarAte'
    | 'entregueEm'
    | 'canceladoEm'
  >
>;

export interface PaginaDePedidos {
  itens: Pedido[];
  proximoCursor: string | null;
}

export abstract class RepositorioDePedidos {
  abstract criar(pedido: NovoPedido): Promise<Pedido>;
  abstract porId(id: string): Promise<Pedido | null>;
  /** Lê o pedido travando a linha (FOR UPDATE) até o fim da transação. */
  abstract travar(id: string): Promise<Pedido | null>;
  abstract porCobranca(cobrancaId: string): Promise<Pedido | null>;
  abstract porPagamento(pagamentoId: string): Promise<Pedido | null>;
  abstract atualizar(id: string, campos: CamposDoPedido): Promise<Pedido>;
  /** Mais recentes primeiro, pelo número. */
  abstract listar(paginacao: { limite: number; cursor?: string }): Promise<PaginaDePedidos>;
  /** Mais recentes primeiro. */
  abstract doAluno(alunoId: string): Promise<Pedido[]>;
  /** Criados em [de, ate), por número. */
  abstract criadosEntre(de: Date, ate: Date): Promise<Pedido[]>;
  /** Pagos em [de, ate). */
  abstract pagosEntre(de: Date, ate: Date): Promise<Pedido[]>;
  abstract contarComSituacao(situacao: SituacaoDoPedido): Promise<number>;
  /** Reserva do PIX ou prazo de retirada vencidos até `agora`. */
  abstract vencidos(agora: Date): Promise<string[]>;
  /**
   * Um checkout de cada vez por aluno, até o fim da transação: o limite de pedidos em aberto e o
   * cupom de primeira compra não podem ser conferidos em paralelo.
   */
  abstract travarAluno(alunoId: string): Promise<void>;
  abstract anonimizarDoAluno(alunoId: string): Promise<number>;
}

export abstract class RepositorioDeConfiguracaoDaLoja {
  abstract obter(): Promise<ConfiguracaoDaLoja>;
  abstract salvar(config: ConfiguracaoDaLoja): Promise<void>;
  /** Cores que a academia guardou como opção para as categorias (hex). */
  abstract coresPersonalizadas(): Promise<string[]>;
  abstract salvarCoresPersonalizadas(cores: readonly string[]): Promise<void>;
  /** O próximo número de pedido da academia. */
  abstract proximoNumero(): Promise<number>;
  /** Usado pelo seed, para a numeração continuar da tela. */
  abstract definirUltimoNumero(numero: number): Promise<void>;
}

export abstract class AlunosDaLoja {
  abstract nomes(ids: readonly string[]): Promise<Map<string, string>>;
  /** Contrato ativo ou em tolerância num plano de 12 meses ou mais. */
  abstract temPlanoAnual(alunoId: string): Promise<boolean>;
}

export const SITUACOES_DA_NOTA_DO_PEDIDO = [
  'aguardando_pagamento',
  'pendente',
  'processando',
  'emitida',
  'rejeitada',
  'cancelada',
  'sem_nota',
] as const;
export type SituacaoDaNotaDoPedido = (typeof SITUACOES_DA_NOTA_DO_PEDIDO)[number];

export abstract class NotasDaLoja {
  /** A situação da NFC-e do pagamento; `null` enquanto ela não existe. */
  abstract doPagamento(pagamentoId: string): Promise<SituacaoDaNotaDoPedido | null>;
}

export abstract class EquipeDaLoja {
  /** Usuários do painel da gerência e da recepção, para o aviso de estoque baixo. */
  abstract usuariosDoAvisoDeEstoque(): Promise<string[]>;
}

export abstract class ModuloDaLoja {
  abstract ligado(): Promise<boolean>;
}

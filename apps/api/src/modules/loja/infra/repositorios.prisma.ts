import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import {
  type CamposDoPedido,
  type FiltroDeProdutos,
  type MovimentoDeEstoque,
  type NovoPedido,
  type NovoProduto,
  type PaginaDePedidos,
  type PaginaDeProdutos,
  RepositorioDeCategorias,
  RepositorioDeConfiguracaoDaLoja,
  RepositorioDeMovimentos,
  RepositorioDePedidos,
  RepositorioDeProdutos,
  type TipoDeMovimento,
} from '../application/portas';
import {
  type Categoria,
  type CorDeCategoria,
  type DadosDaCategoria,
  type DadosDoProduto,
  DadosDaLojaInvalidosError,
  type Produto,
} from '../domain/catalogo';
import { CONFIGURACAO_PADRAO_DA_LOJA, type ConfiguracaoDaLoja } from '../domain/configuracao';
import type {
  Entrega,
  FormaDoPedido,
  ItemDoPedido,
  MotivoDoCancelamento,
  Pedido,
  SituacaoDoPedido,
} from '../domain/pedido';
import type { TipoDeDesconto } from '../domain/cotacao';

// Repositórios da Loja, no cliente da transação do tenant (RLS).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const paraCategoria = (linha: Prisma.CategoriaDaLojaGetPayload<object>): Categoria => ({
  id: linha.id,
  nome: linha.nome,
  cor: linha.cor as CorDeCategoria,
  posicao: linha.posicao,
  ativa: linha.ativa,
});

const paraProduto = (linha: Prisma.ProdutoDaLojaGetPayload<object>): Produto => ({
  id: linha.id,
  nome: linha.nome,
  categoriaId: linha.categoriaId,
  sku: linha.sku,
  precoCentavos: linha.precoCentavos,
  custoCentavos: linha.custoCentavos,
  estoque: linha.estoque,
  reservado: linha.reservado,
  estoqueMinimo: linha.estoqueMinimo,
  descricao: linha.descricao,
  fotoChave: linha.fotoChave,
  apareceNoApp: linha.apareceNoApp,
  avisarEstoqueBaixo: linha.avisarEstoqueBaixo,
  ativo: linha.ativo,
  criadoEm: linha.criadoEm,
});

const camposDoProduto = (dados: DadosDoProduto) => ({
  nome: dados.nome,
  categoriaId: dados.categoriaId,
  sku: dados.sku,
  precoCentavos: dados.precoCentavos,
  custoCentavos: dados.custoCentavos,
  estoqueMinimo: dados.estoqueMinimo,
  descricao: dados.descricao,
  fotoChave: dados.fotoChave,
  apareceNoApp: dados.apareceNoApp,
  avisarEstoqueBaixo: dados.avisarEstoqueBaixo,
  ativo: dados.ativo,
});

const paraPedido = (linha: Prisma.PedidoDaLojaGetPayload<object>): Pedido => ({
  id: linha.id,
  numero: linha.numero,
  alunoId: linha.alunoId,
  itens: linha.itens as unknown as ItemDoPedido[],
  subtotalCentavos: linha.subtotalCentavos,
  descontoCentavos: linha.descontoCentavos,
  totalCentavos: linha.totalCentavos,
  desconto: linha.desconto as TipoDeDesconto | null,
  entrega: linha.entrega as Entrega,
  forma: linha.forma as FormaDoPedido,
  situacao: linha.situacao as SituacaoDoPedido,
  motivoDoCancelamento: linha.motivoDoCancelamento as MotivoDoCancelamento | null,
  reservaAtiva: linha.reservaAtiva,
  reservaExpiraEm: linha.reservaExpiraEm,
  cobrancaId: linha.cobrancaId,
  pagamentoId: linha.pagamentoId,
  pagoEm: linha.pagoEm,
  retirarAte: linha.retirarAte,
  entregueEm: linha.entregueEm,
  canceladoEm: linha.canceladoEm,
  criadoEm: linha.criadoEm,
});

@Injectable()
export class RepositorioDeCategoriasPrisma extends RepositorioDeCategorias {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async listar(): Promise<Categoria[]> {
    const linhas = await this.contexto
      .cliente()
      .categoriaDaLoja.findMany({ orderBy: [{ posicao: 'asc' }, { criadoEm: 'asc' }] });
    return linhas.map(paraCategoria);
  }

  async porId(id: string): Promise<Categoria | null> {
    const linha = await this.contexto.cliente().categoriaDaLoja.findFirst({ where: { id } });
    return linha && paraCategoria(linha);
  }

  async porNome(nome: string): Promise<Categoria | null> {
    const linha = await this.contexto
      .cliente()
      .categoriaDaLoja.findFirst({ where: { nome: { equals: nome, mode: 'insensitive' } } });
    return linha && paraCategoria(linha);
  }

  async criar(dados: DadosDaCategoria): Promise<Categoria> {
    return paraCategoria(
      await this.contexto
        .cliente()
        .categoriaDaLoja.create({ data: { ...dados, tenantId: this.contexto.tenant().id } }),
    );
  }

  async atualizar(id: string, dados: DadosDaCategoria): Promise<Categoria> {
    return paraCategoria(
      await this.contexto.cliente().categoriaDaLoja.update({ where: { id }, data: { ...dados } }),
    );
  }

  async definirPosicoes(posicoes: readonly { id: string; posicao: number }[]): Promise<void> {
    for (const { id, posicao } of posicoes) {
      await this.contexto
        .cliente()
        .categoriaDaLoja.updateMany({ where: { id }, data: { posicao } });
    }
  }

  async excluir(id: string): Promise<void> {
    await this.contexto.cliente().categoriaDaLoja.deleteMany({ where: { id } });
  }
}

type LinhaDoEstoque = { estoque: number };

@Injectable()
export class RepositorioDeProdutosPrisma extends RepositorioDeProdutos {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async todos(): Promise<Produto[]> {
    const linhas = await this.contexto
      .cliente()
      .produtoDaLoja.findMany({ orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }] });
    return linhas.map(paraProduto);
  }

  async porId(id: string): Promise<Produto | null> {
    const linha = await this.contexto.cliente().produtoDaLoja.findFirst({ where: { id } });
    return linha && paraProduto(linha);
  }

  async porIds(ids: readonly string[]): Promise<Produto[]> {
    const linhas = await this.contexto
      .cliente()
      .produtoDaLoja.findMany({ where: { id: { in: [...ids] } } });
    return linhas.map(paraProduto);
  }

  async porSku(sku: string): Promise<Produto | null> {
    const linha = await this.contexto.cliente().produtoDaLoja.findFirst({ where: { sku } });
    return linha && paraProduto(linha);
  }

  async listar(
    { busca, categoriaId }: FiltroDeProdutos,
    { limite, cursor }: { limite: number; cursor?: string },
  ): Promise<PaginaDeProdutos> {
    if (cursor && !UUID.test(cursor)) {
      throw new DadosDaLojaInvalidosError('Cursor inválido.');
    }
    const termo = busca?.trim();
    const linhas = await this.contexto.cliente().produtoDaLoja.findMany({
      where: {
        ...(categoriaId ? { categoriaId } : {}),
        ...(termo
          ? {
              OR: [
                { nome: { contains: termo, mode: 'insensitive' } },
                { sku: { contains: termo, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
      take: limite + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const itens = linhas.slice(0, limite).map(paraProduto);
    return {
      itens,
      proximoCursor: linhas.length > limite ? (itens.at(-1)?.id ?? null) : null,
    };
  }

  contar(): Promise<number> {
    return this.contexto.cliente().produtoDaLoja.count();
  }

  async contarPorCategoria(): Promise<Map<string, number>> {
    const grupos = await this.contexto
      .cliente()
      .produtoDaLoja.groupBy({ by: ['categoriaId'], _count: { _all: true } });
    return new Map(grupos.map((grupo) => [grupo.categoriaId, grupo._count._all]));
  }

  async criar({ estoque, criadoEm, ...dados }: NovoProduto): Promise<Produto> {
    return paraProduto(
      await this.contexto.cliente().produtoDaLoja.create({
        data: {
          ...camposDoProduto(dados),
          estoque,
          criadoEm,
          tenantId: this.contexto.tenant().id,
        },
      }),
    );
  }

  async atualizar(id: string, dados: DadosDoProduto): Promise<Produto> {
    return paraProduto(
      await this.contexto
        .cliente()
        .produtoDaLoja.update({ where: { id }, data: camposDoProduto(dados) }),
    );
  }

  async moverDeCategoria(de: string, para: string): Promise<number> {
    const { count } = await this.contexto
      .cliente()
      .produtoDaLoja.updateMany({ where: { categoriaId: de }, data: { categoriaId: para } });
    return count;
  }

  async ajustarEstoque(id: string, esperado: number, novo: number): Promise<boolean> {
    const { count } = await this.contexto
      .cliente()
      .produtoDaLoja.updateMany({ where: { id, estoque: esperado }, data: { estoque: novo } });
    return count === 1;
  }

  async reservar(id: string, quantidade: number, bloquear: boolean): Promise<boolean> {
    // Quem chega junto espera a linha e reavalia o WHERE com o que o outro confirmou.
    const linhas = await this.contexto.cliente().$executeRaw`
      UPDATE produto_da_loja SET reservado = reservado + ${quantidade}::int
      WHERE id = ${id}::uuid
        AND (${!bloquear}::boolean OR estoque - reservado >= ${quantidade}::int)`;
    return linhas === 1;
  }

  async liberar(id: string, quantidade: number): Promise<void> {
    await this.contexto.cliente().$executeRaw`
      UPDATE produto_da_loja SET reservado = GREATEST(reservado - ${quantidade}::int, 0)
      WHERE id = ${id}::uuid`;
  }

  async baixarReserva(id: string, quantidade: number): Promise<number> {
    const linhas = await this.contexto.cliente().$queryRaw<LinhaDoEstoque[]>`
      UPDATE produto_da_loja
      SET estoque = estoque - ${quantidade}::int,
          reservado = GREATEST(reservado - ${quantidade}::int, 0)
      WHERE id = ${id}::uuid
      RETURNING estoque`;
    return this.estoqueDe(linhas, id);
  }

  async baixarSemReserva(
    id: string,
    quantidade: number,
    bloquear: boolean,
  ): Promise<number | null> {
    const linhas = await this.contexto.cliente().$queryRaw<LinhaDoEstoque[]>`
      UPDATE produto_da_loja SET estoque = estoque - ${quantidade}::int
      WHERE id = ${id}::uuid
        AND (${!bloquear}::boolean OR estoque - reservado >= ${quantidade}::int)
      RETURNING estoque`;
    return linhas[0]?.estoque ?? null;
  }

  async devolver(id: string, quantidade: number): Promise<number> {
    const linhas = await this.contexto.cliente().$queryRaw<LinhaDoEstoque[]>`
      UPDATE produto_da_loja SET estoque = estoque + ${quantidade}::int
      WHERE id = ${id}::uuid
      RETURNING estoque`;
    return this.estoqueDe(linhas, id);
  }

  private estoqueDe(linhas: LinhaDoEstoque[], id: string): number {
    const [linha] = linhas;
    if (!linha) {
      throw new Error(`Produto ${id} não encontrado ao movimentar o estoque.`);
    }
    return linha.estoque;
  }
}

@Injectable()
export class RepositorioDeMovimentosPrisma extends RepositorioDeMovimentos {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async registrar(movimento: MovimentoDeEstoque): Promise<void> {
    await this.contexto
      .cliente()
      .movimentoDeEstoque.create({ data: { ...movimento, tenantId: this.contexto.tenant().id } });
  }

  async doProduto(produtoId: string): Promise<MovimentoDeEstoque[]> {
    const linhas = await this.contexto.cliente().movimentoDeEstoque.findMany({
      where: { produtoId },
      orderBy: [{ ocorridoEm: 'asc' }, { criadoEm: 'asc' }],
    });
    return linhas.map((linha) => ({
      produtoId: linha.produtoId,
      tipo: linha.tipo as TipoDeMovimento,
      quantidade: linha.quantidade,
      estoqueDepois: linha.estoqueDepois,
      pedidoId: linha.pedidoId,
      usuarioId: linha.usuarioId,
      ocorridoEm: linha.ocorridoEm,
    }));
  }

  async vendidosPorProduto(): Promise<Map<string, number>> {
    const grupos = await this.contexto.cliente().movimentoDeEstoque.groupBy({
      by: ['produtoId'],
      where: { tipo: { in: ['venda', 'devolucao'] } },
      _sum: { quantidade: true },
    });
    // A venda é negativa e a devolução, positiva.
    return new Map(grupos.map((grupo) => [grupo.produtoId, -(grupo._sum.quantidade ?? 0)]));
  }
}

@Injectable()
export class RepositorioDePedidosPrisma extends RepositorioDePedidos {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async criar({ itens, ...pedido }: NovoPedido): Promise<Pedido> {
    return paraPedido(
      await this.contexto.cliente().pedidoDaLoja.create({
        data: {
          ...pedido,
          itens: itens as unknown as Prisma.InputJsonArray,
          tenantId: this.contexto.tenant().id,
        },
      }),
    );
  }

  porId(id: string): Promise<Pedido | null> {
    return this.primeiro({ id });
  }

  async travar(id: string): Promise<Pedido | null> {
    await this.contexto.cliente().$queryRaw`
      SELECT id FROM pedido_da_loja WHERE id = ${id}::uuid FOR UPDATE`;
    return this.porId(id);
  }

  porCobranca(cobrancaId: string): Promise<Pedido | null> {
    return this.primeiro({ cobrancaId });
  }

  porPagamento(pagamentoId: string): Promise<Pedido | null> {
    return this.primeiro({ pagamentoId });
  }

  async atualizar(id: string, campos: CamposDoPedido): Promise<Pedido> {
    return paraPedido(
      await this.contexto.cliente().pedidoDaLoja.update({ where: { id }, data: campos }),
    );
  }

  async listar({ limite, cursor }: { limite: number; cursor?: string }): Promise<PaginaDePedidos> {
    const antes = cursor === undefined ? null : Number(cursor);
    if (antes !== null && !Number.isSafeInteger(antes)) {
      throw new DadosDaLojaInvalidosError('Cursor inválido.');
    }
    const linhas = await this.contexto.cliente().pedidoDaLoja.findMany({
      where: antes === null ? {} : { numero: { lt: antes } },
      orderBy: { numero: 'desc' },
      take: limite + 1,
    });
    const itens = linhas.slice(0, limite).map(paraPedido);
    return {
      itens,
      proximoCursor: linhas.length > limite ? String(itens.at(-1)?.numero) : null,
    };
  }

  doAluno(alunoId: string): Promise<Pedido[]> {
    return this.muitos({ alunoId }, { numero: 'desc' });
  }

  criadosEntre(de: Date, ate: Date): Promise<Pedido[]> {
    return this.muitos({ criadoEm: { gte: de, lt: ate } }, { numero: 'asc' });
  }

  pagosEntre(de: Date, ate: Date): Promise<Pedido[]> {
    return this.muitos({ pagoEm: { gte: de, lt: ate } }, { numero: 'asc' });
  }

  contarComSituacao(situacao: SituacaoDoPedido): Promise<number> {
    return this.contexto.cliente().pedidoDaLoja.count({ where: { situacao } });
  }

  async vencidos(agora: Date): Promise<string[]> {
    const linhas = await this.contexto.cliente().pedidoDaLoja.findMany({
      where: {
        OR: [
          { situacao: 'pagamento_pendente', reservaExpiraEm: { lte: agora } },
          { situacao: 'aguardando_retirada', retirarAte: { lte: agora } },
        ],
      },
      orderBy: { numero: 'asc' },
      select: { id: true },
      take: 200,
    });
    return linhas.map((linha) => linha.id);
  }

  async travarAluno(alunoId: string): Promise<void> {
    const chave = `loja:${this.contexto.tenant().id}:${alunoId}`;
    await this.contexto.cliente()
      .$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${chave}, 0))`;
  }

  async anonimizarDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto
      .cliente()
      .pedidoDaLoja.updateMany({ where: { alunoId }, data: { alunoId: null } });
    return count;
  }

  private async primeiro(where: Prisma.PedidoDaLojaWhereInput): Promise<Pedido | null> {
    const linha = await this.contexto.cliente().pedidoDaLoja.findFirst({ where });
    return linha && paraPedido(linha);
  }

  private async muitos(
    where: Prisma.PedidoDaLojaWhereInput,
    orderBy: Prisma.PedidoDaLojaOrderByWithRelationInput,
  ): Promise<Pedido[]> {
    const linhas = await this.contexto.cliente().pedidoDaLoja.findMany({ where, orderBy });
    return linhas.map(paraPedido);
  }
}

@Injectable()
export class RepositorioDeConfiguracaoDaLojaPrisma extends RepositorioDeConfiguracaoDaLoja {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async obter(): Promise<ConfiguracaoDaLoja> {
    const linha = await this.contexto.cliente().configuracaoDaLoja.findFirst();
    return {
      ...CONFIGURACAO_PADRAO_DA_LOJA,
      ...((linha?.regras as Partial<ConfiguracaoDaLoja> | null) ?? {}),
    };
  }

  async salvar(config: ConfiguracaoDaLoja): Promise<void> {
    const tenantId = this.contexto.tenant().id;
    const regras = { ...config } as Prisma.InputJsonObject;
    await this.contexto.cliente().configuracaoDaLoja.upsert({
      where: { tenantId },
      create: { tenantId, regras },
      update: { regras },
    });
  }

  async coresPersonalizadas(): Promise<string[]> {
    const linha = await this.contexto.cliente().configuracaoDaLoja.findFirst();
    return linha?.coresDasCategorias ?? [];
  }

  async salvarCoresPersonalizadas(cores: readonly string[]): Promise<void> {
    const tenantId = this.contexto.tenant().id;
    await this.contexto.cliente().configuracaoDaLoja.upsert({
      where: { tenantId },
      create: { tenantId, coresDasCategorias: [...cores] },
      update: { coresDasCategorias: [...cores] },
    });
  }

  async proximoNumero(): Promise<number> {
    await this.garantirLinha();
    const { ultimoNumero } = await this.contexto.cliente().configuracaoDaLoja.update({
      where: { tenantId: this.contexto.tenant().id },
      data: { ultimoNumero: { increment: 1 } },
    });
    return ultimoNumero;
  }

  async definirUltimoNumero(numero: number): Promise<void> {
    await this.garantirLinha();
    await this.contexto.cliente().configuracaoDaLoja.update({
      where: { tenantId: this.contexto.tenant().id },
      data: { ultimoNumero: numero },
    });
  }

  private async garantirLinha(): Promise<void> {
    await this.contexto.cliente().configuracaoDaLoja.createMany({
      data: [{ tenantId: this.contexto.tenant().id }],
      skipDuplicates: true,
    });
  }
}

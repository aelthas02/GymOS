import type { INestApplicationContext } from '@nestjs/common';
import type { PayloadDoEvento } from '@gymos/shared-events';
import { randomUUID } from 'node:crypto';
import { AlunosModule } from '../alunos/alunos.module';
import { AvisosModule } from '../avisos/avisos.module';
import { Pagamentos } from '../cobranca/application/pagamentos';
import { RepositorioDePagamentos } from '../cobranca/application/portas';
import { RepositorioDeTenants } from '../platform/application/portas';
import { Relogio } from '../platform/domain/relogio';
import { ContextoDoTenant } from '../platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../platform/infra/contexto/executor-de-tenant';
import { ProtecaoDeDadosModule } from '../platform/protecao-de-dados.module';
import { usarBancoDeTeste } from '../platform/testing/banco-de-teste';
import { criarModuloDeEventos } from '../platform/testing/eventos-de-teste';
import { criarTenant } from '../platform/testing/fabricas';
import { usarRedisDeTeste } from '../platform/testing/redis-de-teste';
import { CatalogoDaLoja } from './application/catalogo';
import { PedidosDaLoja } from './application/pedidos';
import {
  AlunosDaLoja,
  EquipeDaLoja,
  RepositorioDePedidos,
  RepositorioDeProdutos,
} from './application/portas';
import { VendasDaLoja } from './application/vendas';
import { LojaModule } from './loja.module';

// O que no T29 depende do banco e mexe com dinheiro ou estoque: a corrida pela última unidade, a
// reserva que vence, o pagamento atrasado, o prazo de retirada e o evento com origem `loja`.
describe('Loja (reserva, pagamento, prazos e corridas)', () => {
  const banco = usarBancoDeTeste();
  const redis = usarRedisDeTeste();
  let app: INestApplicationContext;
  let tenantId: string;
  let categoriaId: string;
  const ANUAL = randomUUID();
  const GERENTE = randomUUID();
  const executor = { usuarioId: randomUUID() };
  const em = (hora: string, dia = '19'): Date => new Date(`2026-11-${dia}T${hora}:00-03:00`);
  let agora = em('10:00');

  const noTenant = <T>(corpo: () => Promise<T>): Promise<T> =>
    app.get(ExecutorDeTenant).runAsTenant(tenantId, corpo);

  beforeAll(async () => {
    app = await criarModuloDeEventos(banco, redis, {}, [
      ProtecaoDeDadosModule,
      AlunosModule,
      AvisosModule,
      LojaModule,
    ]);
    vi.spyOn(app.get(Relogio), 'agora').mockImplementation(() => new Date(agora));
    vi.spyOn(app.get(AlunosDaLoja), 'temPlanoAnual').mockImplementation(async (id) => id === ANUAL);
    vi.spyOn(app.get(EquipeDaLoja), 'usuariosDoAvisoDeEstoque').mockResolvedValue([GERENTE]);
    const criado = await criarTenant(await banco.conectarComoApp());
    tenantId = (await app.get(RepositorioDeTenants).porSlug(criado.slug))?.id ?? '';
    categoriaId = (
      await noTenant(() =>
        app.get(CatalogoDaLoja).criarCategoria(executor, {
          nome: 'Suplementos',
          cor: 'verde',
          posicao: 1,
          ativa: true,
        }),
      )
    ).id;
  });

  beforeEach(() => {
    agora = em('10:00');
  });

  const novoProduto = (estoque: number, precoCentavos = 12900, estoqueMinimo = 0) =>
    noTenant(() =>
      app.get(CatalogoDaLoja).criarProduto(executor, {
        nome: `Produto ${randomUUID().slice(0, 8)}`,
        categoriaId,
        sku: randomUUID().slice(0, 12),
        precoCentavos,
        custoCentavos: 100,
        estoque,
        estoqueMinimo,
        descricao: '',
        fotoChave: null,
        apareceNoApp: true,
        avisarEstoqueBaixo: true,
        ativo: true,
      }),
    );

  const comprar = (produtoId: string, alunoId: string = randomUUID(), quantidade = 1) =>
    noTenant(() =>
      app.get(VendasDaLoja).finalizar(alunoId, {
        itens: [{ produtoId, quantidade }],
        entrega: 'retirada',
        forma: 'pix',
      }),
    );

  const estoque = (id: string) =>
    noTenant(async () => {
      const produto = await app.get(RepositorioDeProdutos).porId(id);
      return { estoque: produto?.estoque, reservado: produto?.reservado };
    });

  const pedido = (id: string) => noTenant(() => app.get(RepositorioDePedidos).porId(id));

  const eventos = <T extends 'PagamentoConfirmado' | 'PagamentoEstornado'>(tipo: T) =>
    noTenant(async () => {
      const linhas = await app.get(ContextoDoTenant).cliente().$queryRaw<
        Array<{ payload: PayloadDoEvento<T> }>
      >`
          SELECT payload FROM evento_outbox WHERE tipo = ${tipo}`;
      return linhas.map((linha) => linha.payload);
    });

  /** O webhook do provedor para o PIX do pedido e, em seguida, o consumidor da Loja. */
  const pagar = async (pedidoId: string, valorCentavos?: number): Promise<string> => {
    const criado = await pedido(pedidoId);
    const anteriores = new Set((await eventos('PagamentoConfirmado')).map((e) => e.pagamentoId));
    const cobrancaId = criado?.cobrancaId ?? '';
    await noTenant(async () => {
      const cobranca = await app.get(Pagamentos).cobranca(cobrancaId);
      await app.get(Pagamentos).aoReceberDoProvedor({
        tipo: 'pagamento_confirmado',
        idEvento: randomUUID(),
        idCobranca: cobranca?.idExterno ?? '',
        valorCentavos: valorCentavos ?? criado?.totalCentavos ?? 0,
        taxaCentavos: 0,
        forma: 'pix',
        ocorridoEm: agora,
      });
    });
    const confirmado = (await eventos('PagamentoConfirmado')).find(
      (payload) => payload.cobrancaId === cobrancaId && !anteriores.has(payload.pagamentoId),
    ) as PayloadDoEvento<'PagamentoConfirmado'>;
    expect(confirmado).toMatchObject({ origem: 'loja', setor: 'loja' });
    await noTenant(() => app.get(PedidosDaLoja).aoConfirmarPagamento(confirmado));
    return confirmado.pagamentoId;
  };

  const processarVencidos = () =>
    noTenant(async () => {
      for (const id of await app.get(PedidosDaLoja).vencidos()) {
        await app.get(PedidosDaLoja).processarVencido(id);
      }
    });

  const pagamento = (id: string) => noTenant(() => app.get(RepositorioDePagamentos).porId(id));

  it('cota no servidor com o desconto do plano anual aplicado por item', async () => {
    const whey = await novoProduto(5, 12900);
    const barra = await novoProduto(5, 1235);

    const cotacao = await noTenant(() =>
      app.get(VendasDaLoja).cotacao(ANUAL, [
        { produtoId: whey.id, quantidade: 1 },
        { produtoId: barra.id, quantidade: 2 },
      ]),
    );

    expect(cotacao.itens.map((item) => item.totalCentavos)).toEqual([11610, 2224]);
    expect(cotacao).toMatchObject({
      subtotalCentavos: 15370,
      descontoCentavos: 1536,
      totalCentavos: 13834,
      desconto: { tipo: 'plano_anual', pontosBase: 1000 },
    });
  });

  it('com uma unidade, só um de dois checkouts simultâneos consegue a reserva', async () => {
    const produto = await novoProduto(1);

    const resultados = await Promise.allSettled([comprar(produto.id), comprar(produto.id)]);

    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(resultados.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { motivo: 'sem_estoque' },
    });
    expect(await estoque(produto.id)).toEqual({ estoque: 1, reservado: 1 });
    await expect(comprar(produto.id)).rejects.toMatchObject({ motivo: 'sem_estoque' });
  });

  it('o pagamento confirmado converte a reserva em baixa e avisa o estoque baixo', async () => {
    const produto = await novoProduto(6, 5900, 6);
    const { pedido: criado } = await comprar(produto.id);

    await pagar(criado.id);

    expect(await estoque(produto.id)).toEqual({ estoque: 5, reservado: 0 });
    expect((await pedido(criado.id))?.situacao).toBe('aguardando_retirada');
    const avisos = await noTenant(() =>
      app
        .get(ContextoDoTenant)
        .cliente()
        .aviso.findMany({ where: { destinatarioId: GERENTE } }),
    );
    expect(avisos.map((aviso) => aviso.titulo)).toEqual(['Estoque baixo']);
  });

  it('a reserva vence em 15 min; o pagamento atrasado sem estoque é estornado', async () => {
    const produto = await novoProduto(1);
    const { pedido: atrasado } = await comprar(produto.id);
    agora = em('10:14');
    await processarVencidos();
    expect(await estoque(produto.id)).toEqual({ estoque: 1, reservado: 1 });
    agora = em('10:15');
    await processarVencidos();
    expect(await estoque(produto.id)).toEqual({ estoque: 1, reservado: 0 });
    const { pedido: outro } = await comprar(produto.id);
    await pagar(outro.id);

    const pagamentoId = await pagar(atrasado.id);

    expect(await pedido(atrasado.id)).toMatchObject({
      situacao: 'cancelado',
      motivoDoCancelamento: 'sem_estoque',
    });
    expect((await pagamento(pagamentoId))?.situacao).toBe('estornado');
    expect(await estoque(produto.id)).toEqual({ estoque: 0, reservado: 0 });
  });

  it('o pagamento atrasado com estoque ainda é atendido', async () => {
    const produto = await novoProduto(2);
    const { pedido: atrasado } = await comprar(produto.id);
    agora = em('10:20');
    await processarVencidos();

    await pagar(atrasado.id);

    expect((await pedido(atrasado.id))?.situacao).toBe('aguardando_retirada');
    expect(await estoque(produto.id)).toEqual({ estoque: 1, reservado: 0 });
  });

  it('o pedido pago e não retirado em 3 dias é cancelado, estornado e o estoque volta', async () => {
    const produto = await novoProduto(3);
    const { pedido: criado } = await comprar(produto.id);
    const pagamentoId = await pagar(criado.id);
    agora = em('09:59', '22');
    await processarVencidos();
    expect((await pedido(criado.id))?.situacao).toBe('aguardando_retirada');

    agora = em('10:00', '22');
    await processarVencidos();

    expect(await pedido(criado.id)).toMatchObject({
      situacao: 'cancelado',
      motivoDoCancelamento: 'retirada_vencida',
    });
    expect((await pagamento(pagamentoId))?.situacao).toBe('estornado');
    expect(await estoque(produto.id)).toEqual({ estoque: 3, reservado: 0 });
    expect(
      (await eventos('PagamentoEstornado')).find((e) => e.pagamentoId === pagamentoId),
    ).toMatchObject({ total: true });
  });

  it('pagamento menor que o total é estornado e solta a reserva; repetido não estorna', async () => {
    const produto = await novoProduto(2);
    const { pedido: menor } = await comprar(produto.id);
    const parcial = await pagar(menor.id, 100);
    expect((await pagamento(parcial))?.situacao).toBe('estornado');
    expect((await pedido(menor.id))?.situacao).toBe('cancelado');
    expect(await estoque(produto.id)).toEqual({ estoque: 2, reservado: 0 });

    const { pedido: inteiro } = await comprar(produto.id);
    const pagamentoId = await pagar(inteiro.id);
    const evento = (await eventos('PagamentoConfirmado')).find(
      (e) => e.pagamentoId === pagamentoId,
    );
    await noTenant(() =>
      app.get(PedidosDaLoja).aoConfirmarPagamento(evento as PayloadDoEvento<'PagamentoConfirmado'>),
    );
    // Um segundo PIX do mesmo pedido volta para o aluno, sem baixar de novo.
    const repetido = await pagar(inteiro.id);

    expect((await pagamento(pagamentoId))?.situacao).toBe('confirmado');
    expect((await pagamento(repetido))?.situacao).toBe('estornado');
    expect(await estoque(produto.id)).toEqual({ estoque: 1, reservado: 0 });
  });

  it('excluir categoria com produtos exige o destino', async () => {
    const catalogo = app.get(CatalogoDaLoja);
    const destino = await noTenant(() =>
      catalogo.criarCategoria(executor, {
        nome: 'Destino',
        cor: 'azul',
        posicao: 2,
        ativa: true,
      }),
    );
    await novoProduto(1);

    await expect(
      noTenant(() => catalogo.excluirCategoria(executor, categoriaId)),
    ).rejects.toMatchObject({ name: 'CategoriaComProdutosError' });
    await noTenant(() => catalogo.excluirCategoria(executor, categoriaId, destino.id));

    const restantes = await noTenant(() => catalogo.listarCategorias());
    expect(restantes).toHaveLength(1);
    expect(restantes[0]).toMatchObject({ id: destino.id, posicao: 1 });
    expect(restantes[0]?.produtos).toBeGreaterThan(0);
  });
});

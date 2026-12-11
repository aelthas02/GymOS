import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  UseFilters,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import {
  RequireModule,
  RequirePermission,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import { CatalogoDaLoja } from '../../application/catalogo';
import { PedidosDaLoja } from '../../application/pedidos';
import {
  CategoriaComContagemDto,
  CategoriaDto,
  ConfiguracaoDaLojaDto,
  CoresDasCategoriasDto,
  SalvarCoresDasCategoriasDto,
  ConsultaDaExportacaoDto,
  ConsultaDeProdutosDto,
  DadosDaCategoriaDto,
  EdicaoDoProdutoDto,
  EntregaDoPedidoDto,
  ExclusaoDeCategoriaDto,
  NovoProdutoDto,
  PaginacaoDto,
  PaginaDePedidosDto,
  PaginaDeProdutosDto,
  PedidoDoPainelDto,
  ProdutoDto,
  ResumoDaLojaDto,
} from './dto';
import { ErrosDaLojaFilter } from './erros.filter';
import { pedidoDoPainelDto, produtoDto } from './mapeamento';

const executor = (sessao: ReivindicacoesDoAcesso) => ({ usuarioId: sessao.sujeitoId });
const uuid = new ParseUUIDPipe({ version: '4' });
const ITENS_POR_PAGINA = 20;

/**
 * Módulo Loja no painel (T29). Com o módulo desligado, toda rota responde 404. A Recepção vê e
 * entrega os pedidos (`loja:ver` e `loja:criar`); o catálogo e as regras pedem `loja:editar`, e
 * excluir categoria ou cancelar pedido (com estorno), `loja:excluir`.
 */
@ApiTags('loja')
@UseFilters(ErrosDaLojaFilter)
@RequireModule('loja')
@Controller('loja')
export class LojaController {
  constructor(
    private readonly catalogo: CatalogoDaLoja,
    private readonly pedidos: PedidosDaLoja,
  ) {}

  // ---------- Categorias ----------

  @Get('categorias')
  @RequirePermission('loja:ver')
  @ApiOperation({
    operationId: 'categoriasDaLoja',
    summary: 'Categorias na ordem da vitrine, com a contagem de produtos (LojaCategorias).',
  })
  @ApiOkResponse({ type: [CategoriaComContagemDto] })
  categorias(): Promise<CategoriaComContagemDto[]> {
    return this.catalogo.listarCategorias();
  }

  @Get('categorias/cores')
  @RequirePermission('loja:ver')
  @ApiOperation({
    operationId: 'coresDasCategoriasDaLoja',
    summary: 'Cores sugeridas e as que a academia guardou para as categorias.',
  })
  @ApiOkResponse({ type: CoresDasCategoriasDto })
  coresDasCategorias(): Promise<CoresDasCategoriasDto> {
    return this.catalogo.coresDasCategorias();
  }

  @Put('categorias/cores')
  @RequirePermission('loja:editar')
  @ApiOperation({
    operationId: 'salvarCoresDasCategoriasDaLoja',
    summary: 'Troca a lista de cores personalizadas (adicionar e remover).',
  })
  @ApiOkResponse({ type: CoresDasCategoriasDto })
  salvarCoresDasCategorias(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: SalvarCoresDasCategoriasDto,
  ): Promise<CoresDasCategoriasDto> {
    return this.catalogo.salvarCoresDasCategorias(executor(sessao), corpo.personalizadas);
  }

  @Post('categorias')
  @RequirePermission('loja:editar')
  @ApiOperation({ operationId: 'criarCategoriaDaLoja', summary: 'Nova categoria.' })
  @ApiCreatedResponse({ type: CategoriaDto })
  @ApiConflictResponse()
  criarCategoria(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: DadosDaCategoriaDto,
  ): Promise<CategoriaDto> {
    return this.catalogo.criarCategoria(executor(sessao), { ...corpo });
  }

  @Put('categorias/:id')
  @RequirePermission('loja:editar')
  @ApiOperation({ operationId: 'editarCategoriaDaLoja', summary: 'Edita a categoria.' })
  @ApiOkResponse({ type: CategoriaDto })
  @ApiNotFoundResponse()
  editarCategoria(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: DadosDaCategoriaDto,
  ): Promise<CategoriaDto> {
    return this.catalogo.editarCategoria(executor(sessao), id, { ...corpo });
  }

  @Delete('categorias/:id')
  @HttpCode(204)
  @RequirePermission('loja:excluir')
  @ApiOperation({
    operationId: 'excluirCategoriaDaLoja',
    summary: 'Exclui a categoria; com produtos, exige o destino deles.',
  })
  @ApiNoContentResponse()
  @ApiConflictResponse({
    description: 'Tem produtos e não veio `destinoId`; `produtos` diz quantos.',
  })
  excluirCategoria(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Query() consulta: ExclusaoDeCategoriaDto,
  ): Promise<void> {
    return this.catalogo.excluirCategoria(executor(sessao), id, consulta.destinoId);
  }

  // ---------- Produtos ----------

  @Get('produtos')
  @RequirePermission('loja:ver')
  @ApiOperation({
    operationId: 'produtosDaLoja',
    summary: 'Produtos por cursor, com busca e filtro por categoria (LojaProdutos).',
  })
  @ApiOkResponse({ type: PaginaDeProdutosDto })
  async produtos(@Query() consulta: ConsultaDeProdutosDto): Promise<PaginaDeProdutosDto> {
    const pagina = await this.catalogo.listarProdutos(
      { busca: consulta.busca, categoriaId: consulta.categoriaId },
      { limite: consulta.limite ?? ITENS_POR_PAGINA, cursor: consulta.cursor },
    );
    return { ...pagina, itens: pagina.itens.map(produtoDto) };
  }

  @Get('produtos/:id')
  @RequirePermission('loja:ver')
  @ApiOperation({ operationId: 'produtoDaLoja', summary: 'Um produto.' })
  @ApiOkResponse({ type: ProdutoDto })
  @ApiNotFoundResponse()
  async produto(@Param('id', uuid) id: string): Promise<ProdutoDto> {
    return produtoDto(await this.catalogo.obterProduto(id));
  }

  @Post('produtos')
  @RequirePermission('loja:editar')
  @ApiOperation({ operationId: 'criarProdutoDaLoja', summary: 'Novo produto.' })
  @ApiCreatedResponse({ type: ProdutoDto })
  @ApiConflictResponse({ description: 'Código (SKU) repetido.' })
  async criarProduto(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: NovoProdutoDto,
  ): Promise<ProdutoDto> {
    return produtoDto(await this.catalogo.criarProduto(executor(sessao), { ...corpo }));
  }

  @Put('produtos/:id')
  @RequirePermission('loja:editar')
  @ApiOperation({
    operationId: 'editarProdutoDaLoja',
    summary: 'Edita o produto; mudar o estoque registra um ajuste.',
  })
  @ApiOkResponse({ type: ProdutoDto })
  @ApiConflictResponse({ description: 'SKU repetido ou o estoque mudou durante a edição.' })
  async editarProduto(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: EdicaoDoProdutoDto,
  ): Promise<ProdutoDto> {
    return produtoDto(await this.catalogo.editarProduto(executor(sessao), id, { ...corpo }));
  }

  // ---------- Pedidos ----------

  @Get('pedidos')
  @RequirePermission('loja:ver')
  @ApiOperation({ operationId: 'pedidosDaLoja', summary: 'Pedidos, os mais recentes primeiro.' })
  @ApiOkResponse({ type: PaginaDePedidosDto })
  async listarPedidos(@Query() consulta: PaginacaoDto): Promise<PaginaDePedidosDto> {
    const pagina = await this.pedidos.listar({
      limite: consulta.limite ?? ITENS_POR_PAGINA,
      cursor: consulta.cursor,
    });
    return { ...pagina, itens: pagina.itens.map(pedidoDoPainelDto) };
  }

  @Get('pedidos/resumo')
  @RequirePermission('loja:ver')
  @ApiOperation({
    operationId: 'resumoDaLoja',
    summary: 'KPIs do mês e o estoque dos produtos que estão acabando (LojaPedidos).',
  })
  @ApiOkResponse({ type: ResumoDaLojaDto })
  resumo(): Promise<ResumoDaLojaDto> {
    return this.pedidos.resumo();
  }

  @Get('pedidos/exportacao')
  @RequirePermission('loja:ver')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @ApiOperation({ operationId: 'exportarVendasDaLoja', summary: 'CSV das vendas do mês.' })
  @ApiProduces('text/csv')
  @ApiOkResponse({ description: 'Arquivo CSV (UTF-8 com BOM, separador `;`).', type: String })
  async exportar(
    @Query() consulta: ConsultaDaExportacaoDto,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<string> {
    const { nome, conteudo } = await this.pedidos.exportarCsv(consulta.mes);
    resposta.setHeader('Content-Disposition', `attachment; filename="${nome}"`);
    return conteudo;
  }

  @Get('pedidos/:id')
  @RequirePermission('loja:ver')
  @ApiOperation({ operationId: 'pedidoDaLoja', summary: 'O pedido aberto no painel.' })
  @ApiOkResponse({ type: PedidoDoPainelDto })
  @ApiNotFoundResponse()
  async pedido(@Param('id', uuid) id: string): Promise<PedidoDoPainelDto> {
    return pedidoDoPainelDto(await this.pedidos.detalhe(id));
  }

  @Post('pedidos/:id/entrega')
  @HttpCode(200)
  @RequirePermission('loja:criar')
  @ApiOperation({
    operationId: 'entregarPedidoDaLoja',
    summary: 'Marca como entregue; o pedido do balcão registra o pagamento aqui.',
  })
  @ApiOkResponse({ type: PedidoDoPainelDto })
  @ApiConflictResponse()
  async entregar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: EntregaDoPedidoDto,
  ): Promise<PedidoDoPainelDto> {
    return pedidoDoPainelDto(
      await this.pedidos.entregar(executor(sessao), id, corpo.formaDoPagamento),
    );
  }

  @Post('pedidos/:id/cancelamento')
  @HttpCode(200)
  @RequirePermission('loja:excluir')
  @ApiOperation({
    operationId: 'cancelarPedidoDaLoja',
    summary: 'Cancela o pedido, devolve o estoque e estorna o que foi pago.',
  })
  @ApiOkResponse({ type: PedidoDoPainelDto })
  @ApiConflictResponse()
  async cancelar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<PedidoDoPainelDto> {
    return pedidoDoPainelDto(await this.pedidos.cancelar(executor(sessao), id));
  }

  // ---------- Regras ----------

  @Get('configuracoes')
  @RequirePermission('loja:ver')
  @ApiOperation({ operationId: 'configuracaoDaLoja', summary: 'Regras da loja (LojaConfig).' })
  @ApiOkResponse({ type: ConfiguracaoDaLojaDto })
  configuracao(): Promise<ConfiguracaoDaLojaDto> {
    return this.catalogo.configuracao();
  }

  @Put('configuracoes')
  @RequirePermission('loja:editar')
  @ApiOperation({ operationId: 'salvarConfiguracaoDaLoja', summary: 'Salva as regras da loja.' })
  @ApiOkResponse({ type: ConfiguracaoDaLojaDto })
  salvarConfiguracao(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: ConfiguracaoDaLojaDto,
  ): Promise<ConfiguracaoDaLojaDto> {
    return this.catalogo.salvarConfiguracao(executor(sessao), { ...corpo });
  }
}

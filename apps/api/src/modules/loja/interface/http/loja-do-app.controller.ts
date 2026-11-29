import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseFilters,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import {
  Autenticado,
  RequireModule,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import { VendasDaLoja } from '../../application/vendas';
import {
  CarrinhoDto,
  CompraDto,
  ConsultaDaVitrineDto,
  CotacaoDto,
  PedidoNoAppDto,
  VitrineDto,
} from './dto';
import { ErrosDaLojaFilter } from './erros.filter';
import { pedidoNoAppDto } from './mapeamento';

/** A cotação do carrinho (T34): preço, desconto e total vêm só daqui. */
@ApiTags('loja')
@UseFilters(ErrosDaLojaFilter)
@RequireModule('loja')
@Controller('loja/carrinho')
export class CarrinhoDaLojaController {
  constructor(private readonly vendas: VendasDaLoja) {}

  @Post('cotacao')
  @HttpCode(200)
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'cotarCarrinhoDaLoja',
    summary: 'Itens, descontos e total do carrinho; o app só exibe.',
  })
  @ApiOkResponse({ type: CotacaoDto })
  @ApiConflictResponse({ description: 'Produto indisponível.' })
  cotar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: CarrinhoDto,
  ): Promise<CotacaoDto> {
    return this.vendas.cotacao(sessao.sujeitoId, corpo.itens);
  }
}

/** A loja no app do aluno (T34): vitrine, finalizar com PIX (ou no balcão) e meus pedidos. */
@ApiTags('loja')
@UseFilters(ErrosDaLojaFilter)
@RequireModule('loja')
@Controller('app/loja')
export class LojaDoAppController {
  constructor(private readonly vendas: VendasDaLoja) {}

  @Get('vitrine')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'vitrineDaLoja',
    summary: 'Produtos por categoria, com o preço do aluno e as formas aceitas.',
  })
  @ApiOkResponse({ type: VitrineDto })
  vitrine(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Query() consulta: ConsultaDaVitrineDto,
  ): Promise<VitrineDto> {
    return this.vendas.vitrine(sessao.sujeitoId, consulta.categoriaId);
  }

  @Post('pedidos')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'finalizarCompraNaLoja',
    summary: 'Reserva o estoque e gera o PIX (a reserva vale 15 min).',
  })
  @ApiCreatedResponse({ type: PedidoNoAppDto })
  @ApiConflictResponse({
    description: 'Compra recusada; `motivo` diz por quê (ex.: `sem_estoque`).',
  })
  async finalizar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: CompraDto,
  ): Promise<PedidoNoAppDto> {
    return pedidoNoAppDto(await this.vendas.finalizar(sessao.sujeitoId, { ...corpo }));
  }

  @Get('pedidos')
  @Autenticado('aluno')
  @ApiOperation({ operationId: 'meusPedidosDaLoja', summary: 'Os pedidos do aluno.' })
  @ApiOkResponse({ type: [PedidoNoAppDto] })
  async meus(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<PedidoNoAppDto[]> {
    return (await this.vendas.meusPedidos(sessao.sujeitoId)).map(pedidoNoAppDto);
  }

  @Get('pedidos/:id')
  @Autenticado('aluno')
  @ApiOperation({ operationId: 'meuPedidoDaLoja', summary: 'Um pedido do aluno.' })
  @ApiOkResponse({ type: PedidoNoAppDto })
  @ApiNotFoundResponse()
  async meu(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<PedidoNoAppDto> {
    return pedidoNoAppDto(await this.vendas.meuPedido(sessao.sujeitoId, id));
  }
}

import {
  type ArgumentsHost,
  BadRequestException,
  Body,
  Catch,
  Controller,
  Delete,
  type ExceptionFilter,
  ForbiddenException,
  Get,
  HttpCode,
  type HttpException,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UnauthorizedException,
  UseFilters,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ObterPerfil } from '../../../autenticacao/application/perfil';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import { RequirePermission, SessaoAtual } from '../../../autenticacao/interface/http/decoradores';
import { ContextoDoTenant } from '../../../platform/infra/contexto/contexto-do-tenant';
import {
  RelatorioInvalidoError,
  RelatorioNaoEncontradoError,
  RelatorioSemPermissaoError,
} from '../../application/erros';
import { ExportacoesDeRelatorios } from '../../application/exportacoes';
import type { RelatorioSalvo } from '../../application/portas';
import { Relatorios } from '../../application/relatorios';
import { RelatoriosSalvos } from '../../application/salvos';
import {
  CHAVES_DE_BLOCO,
  CHAVES_DE_TABELA,
  type ChaveDeBloco,
  type ChaveDeTabela,
  type QuemPede,
} from '../../domain/catalogo';
import {
  BlocoDoRelatorioDto,
  ConsultaDasOpcoesDto,
  ExportacaoDoRelatorioDto,
  FiltrosDoRelatorioDto,
  NovaExportacaoDto,
  NovoRelatorioSalvoDto,
  OpcoesDosRelatoriosDto,
  RelatorioSalvoDto,
  TabelaDoRelatorioDto,
} from './dto';

/** Linhas que a tela mostra; a exportação leva todas. */
export const LINHAS_NA_TELA = 500;

function paraHttp(erro: Error): HttpException {
  if (erro instanceof RelatorioNaoEncontradoError) {
    return new NotFoundException(erro.message);
  }
  return erro instanceof RelatorioSemPermissaoError
    ? new ForbiddenException(erro.message)
    : new BadRequestException(erro.message);
}

@Catch(RelatorioInvalidoError, RelatorioNaoEncontradoError, RelatorioSemPermissaoError)
export class ErrosDosRelatoriosFilter implements ExceptionFilter {
  catch(erro: Error, host: ArgumentsHost): void {
    const http = paraHttp(erro);
    host.switchToHttp().getResponse<Response>().status(http.getStatus()).json(http.getResponse());
  }
}

const salvoParaDto = (salvo: RelatorioSalvo): RelatorioSalvoDto => ({
  id: salvo.id,
  nome: salvo.nome,
  filtros: salvo.filtros,
  criadoEm: salvo.criadoEm.toISOString(),
});

/** Relatórios no painel (`Relatorios.html`). Cada bloco e tabela exige também a permissão do dono. */
@ApiTags('relatorios')
@UseFilters(ErrosDosRelatoriosFilter)
@Controller('relatorios')
export class RelatoriosController {
  constructor(
    private readonly relatorios: Relatorios,
    private readonly salvos: RelatoriosSalvos,
    private readonly exportacoes: ExportacoesDeRelatorios,
    private readonly perfil: ObterPerfil,
    private readonly contexto: ContextoDoTenant,
  ) {}

  private async quem(sessao: ReivindicacoesDoAcesso): Promise<QuemPede> {
    const perfil = await this.perfil.executar(this.contexto.tenant(), sessao);
    if (!perfil) {
      throw new UnauthorizedException();
    }
    return { permissoes: perfil.permissoes, modulos: perfil.modulos };
  }

  @Get('opcoes')
  @RequirePermission('relatorios:ver')
  @ApiOperation({
    operationId: 'opcoesDosRelatorios',
    summary: 'Período inicial, filtros, tipos, blocos e relatórios prontos que a pessoa vê.',
  })
  @ApiOkResponse({ type: OpcoesDosRelatoriosDto })
  async opcoes(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Query() consulta: ConsultaDasOpcoesDto,
  ): Promise<OpcoesDosRelatoriosDto> {
    return this.relatorios.opcoes(await this.quem(sessao), consulta);
  }

  @Get('blocos/:bloco')
  @RequirePermission('relatorios:ver')
  @ApiOperation({
    operationId: 'blocoDoRelatorio',
    summary:
      'Um bloco de gráfico. Renovação = renovados ÷ com término; saldo = adesões − encerramentos; inadimplência = em atraso ÷ ativos.',
  })
  @ApiParam({ name: 'bloco', enum: CHAVES_DE_BLOCO })
  @ApiOkResponse({ type: BlocoDoRelatorioDto })
  @ApiNotFoundResponse({ description: 'Bloco inexistente ou de módulo desligado.' })
  async bloco(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('bloco') bloco: ChaveDeBloco,
    @Query() filtros: FiltrosDoRelatorioDto,
  ): Promise<BlocoDoRelatorioDto> {
    if (!CHAVES_DE_BLOCO.includes(bloco)) {
      throw new RelatorioNaoEncontradoError();
    }
    return this.relatorios.bloco(await this.quem(sessao), bloco, filtros);
  }

  @Get('tabelas/:tabela')
  @RequirePermission('relatorios:ver')
  @ApiOperation({
    operationId: 'tabelaDoRelatorio',
    summary: 'A tabela do tipo, o detalhe de lançamentos ou um relatório pronto (até 500 linhas).',
  })
  @ApiParam({ name: 'tabela', enum: CHAVES_DE_TABELA })
  @ApiOkResponse({ type: TabelaDoRelatorioDto })
  @ApiNotFoundResponse({ description: 'Tabela inexistente ou de módulo desligado.' })
  async tabela(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('tabela') chave: ChaveDeTabela,
    @Query() filtros: FiltrosDoRelatorioDto,
  ): Promise<TabelaDoRelatorioDto> {
    if (!CHAVES_DE_TABELA.includes(chave)) {
      throw new RelatorioNaoEncontradoError();
    }
    const tabela = await this.relatorios.tabela(await this.quem(sessao), chave, filtros);
    if (tabela.linhas.length <= LINHAS_NA_TELA) {
      return tabela;
    }
    return {
      ...tabela,
      linhas: tabela.linhas.slice(0, LINHAS_NA_TELA),
      aviso: `Mostrando ${LINHAS_NA_TELA} de ${tabela.linhas.length} linhas. Exporte para ver todas.`,
    };
  }

  @Get('salvos')
  @RequirePermission('relatorios:ver')
  @ApiOperation({ operationId: 'listarRelatoriosSalvos', summary: 'Filtros salvos por quem pede.' })
  @ApiOkResponse({ type: [RelatorioSalvoDto] })
  async listarSalvos(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<RelatorioSalvoDto[]> {
    return (await this.salvos.listar(sessao.sujeitoId)).map(salvoParaDto);
  }

  @Post('salvos')
  @RequirePermission('relatorios:criar')
  @ApiOperation({
    operationId: 'salvarRelatorio',
    summary: 'Salva os filtros com um nome; o mesmo nome substitui.',
  })
  @ApiCreatedResponse({ type: RelatorioSalvoDto })
  async salvar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: NovoRelatorioSalvoDto,
  ): Promise<RelatorioSalvoDto> {
    return salvoParaDto(
      await this.salvos.salvar({ usuarioId: sessao.sujeitoId }, corpo.nome, corpo.filtros),
    );
  }

  @Delete('salvos/:id')
  @HttpCode(204)
  @RequirePermission('relatorios:criar')
  @ApiOperation({ operationId: 'excluirRelatorioSalvo', summary: 'Exclui um relatório salvo.' })
  @ApiNoContentResponse()
  async excluirSalvo(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.salvos.excluir({ usuarioId: sessao.sujeitoId }, id);
  }

  @Post('exportacoes')
  @HttpCode(202)
  @RequirePermission('relatorios:ver')
  @ApiOperation({
    operationId: 'exportarRelatorio',
    summary: 'Põe a exportação em PDF ou Excel na fila.',
  })
  @ApiAcceptedResponse({ type: ExportacaoDoRelatorioDto })
  async exportar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: NovaExportacaoDto,
  ): Promise<ExportacaoDoRelatorioDto> {
    return this.exportacoes.pedir({ usuarioId: sessao.sujeitoId }, await this.quem(sessao), corpo);
  }

  @Get('exportacoes/:id')
  @RequirePermission('relatorios:ver')
  @ApiOperation({
    operationId: 'obterExportacaoDeRelatorio',
    summary: 'Situação da exportação e, quando pronta, a URL assinada (só para quem pediu).',
  })
  @ApiOkResponse({ type: ExportacaoDoRelatorioDto })
  @ApiNotFoundResponse({ description: 'Exportação inexistente ou de outra pessoa.' })
  obterExportacao(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ExportacaoDoRelatorioDto> {
    return this.exportacoes.obter(sessao.sujeitoId, id);
  }
}

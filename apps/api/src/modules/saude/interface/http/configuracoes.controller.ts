import { Body, Controller, Get, Put, UseFilters } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import { ConcessaoNegadaFilter } from '../../../autenticacao/interface/http/concessao-negada.filter';
import {
  RequireModule,
  RequirePermission,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import { ConfiguracaoDasAvaliacoes } from '../../application/configuracao';
import { ConfiguracaoDeAvaliacoesDto, QuemPodeVerDto, TipoQueVeAvaliacoesDto } from './dto';
import { ErrosDaSaudeFilter } from './erros.filter';

/**
 * Aba Configurações da Saúde: os blocos "Avaliações físicas" e "Privacidade" (T30a). Os blocos de
 * Nutrição e Personal entram com o T30b e o T30c, em rotas próprias.
 */
@ApiTags('saude')
@UseFilters(ErrosDaSaudeFilter, ConcessaoNegadaFilter)
@RequireModule('saude')
@Controller('saude/configuracoes')
export class ConfiguracoesDaSaudeController {
  constructor(private readonly configuracao: ConfiguracaoDasAvaliacoes) {}

  @Get('avaliacoes')
  @RequirePermission('saude:ver')
  @ApiOperation({
    operationId: 'configuracaoDasAvaliacoes',
    summary: 'Periodicidade, aviso, campos obrigatórios e "mostrar no app".',
  })
  @ApiOkResponse({ type: ConfiguracaoDeAvaliacoesDto })
  obter(): Promise<ConfiguracaoDeAvaliacoesDto> {
    return this.configuracao.obter();
  }

  @Put('avaliacoes')
  @RequirePermission('saude:editar')
  @ApiOperation({
    operationId: 'salvarConfiguracaoDasAvaliacoes',
    summary: 'Salva as regras das avaliações e reagenda os lembretes.',
  })
  @ApiOkResponse({ type: ConfiguracaoDeAvaliacoesDto })
  salvar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: ConfiguracaoDeAvaliacoesDto,
  ): Promise<ConfiguracaoDeAvaliacoesDto> {
    return this.configuracao.salvar({ usuarioId: sessao.sujeitoId }, { ...corpo });
  }

  @Get('quem-pode-ver')
  @RequirePermission('saude:ver')
  @ApiOperation({
    operationId: 'quemPodeVerAvaliacoes',
    summary: 'Tipos de acesso e se veem as avaliações (o Administrador sempre vê).',
  })
  @ApiOkResponse({ type: [TipoQueVeAvaliacoesDto] })
  quemPodeVer(): Promise<TipoQueVeAvaliacoesDto[]> {
    return this.configuracao.quemPodeVer();
  }

  @Put('quem-pode-ver')
  @RequirePermission('permissoes:editar')
  @ApiOperation({
    operationId: 'definirQuemPodeVerAvaliacoes',
    summary: 'Define os tipos de acesso que veem as avaliações (como na tela Permissões).',
  })
  @ApiOkResponse({ type: [TipoQueVeAvaliacoesDto] })
  definir(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: QuemPodeVerDto,
  ): Promise<TipoQueVeAvaliacoesDto[]> {
    return this.configuracao.definirQuemPodeVer(sessao.sujeitoId, corpo.tipoDeAcessoIds);
  }
}

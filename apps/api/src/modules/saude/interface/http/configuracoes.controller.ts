import { Body, Controller, Get, Put, UseFilters } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import { ConcessaoNegadaFilter } from '../../../autenticacao/interface/http/concessao-negada.filter';
import {
  RequireModule,
  RequirePermission,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import { AgendaDaNutricao } from '../../application/agenda-da-nutricao';
import { ConfiguracaoDasAvaliacoes } from '../../application/configuracao';
import { ConfiguracaoDoPersonal } from '../../application/configuracao-do-personal';
import { ConfiguracaoDePersonalDto } from './dto-do-personal';
import { ConfiguracaoDaAgendaDeNutricaoDto, ConfiguracaoDeNutricaoDto } from './dto-da-nutricao';
import { ConfiguracaoDeAvaliacoesDto, QuemPodeVerDto, TipoQueVeAvaliacoesDto } from './dto';
import { ErrosDaSaudeFilter } from './erros.filter';

/**
 * Aba Configurações da Saúde: os blocos "Avaliações físicas" e "Privacidade" (T30a), "Nutrição"
 * (T30b) e "Personal trainer" (T30c), cada domínio na sua rota.
 */
@ApiTags('saude')
@UseFilters(ErrosDaSaudeFilter, ConcessaoNegadaFilter)
@RequireModule('saude')
@Controller('saude/configuracoes')
export class ConfiguracoesDaSaudeController {
  constructor(
    private readonly configuracao: ConfiguracaoDasAvaliacoes,
    private readonly agenda: AgendaDaNutricao,
    private readonly doPersonal: ConfiguracaoDoPersonal,
  ) {}

  @Get('personal')
  @RequirePermission('saude:ver')
  @ApiOperation({
    operationId: 'configuracaoDoPersonal',
    summary: 'Sessões de personal: duração, validade dos pacotes, cancelamento e lembrete.',
  })
  @ApiOkResponse({ type: ConfiguracaoDePersonalDto })
  personal(): Promise<ConfiguracaoDePersonalDto> {
    return this.doPersonal.obter();
  }

  @Put('personal')
  @RequirePermission('saude:editar')
  @ApiOperation({
    operationId: 'salvarConfiguracaoDoPersonal',
    summary: 'Salva as regras do personal e reagenda os lembretes.',
  })
  @ApiOkResponse({ type: ConfiguracaoDePersonalDto })
  salvarPersonal(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: ConfiguracaoDePersonalDto,
  ): Promise<ConfiguracaoDePersonalDto> {
    return this.doPersonal.salvar({ usuarioId: sessao.sujeitoId }, { ...corpo });
  }

  @Get('nutricao')
  @RequirePermission('saude:ver')
  @ApiOperation({
    operationId: 'configuracaoDaNutricao',
    summary: 'Agenda da nutricionista: atendimento, duração, almoço, cancelamento e falta.',
  })
  @ApiOkResponse({ type: ConfiguracaoDaAgendaDeNutricaoDto })
  nutricao(): Promise<ConfiguracaoDaAgendaDeNutricaoDto> {
    return this.agenda.obter();
  }

  @Put('nutricao')
  @RequirePermission('saude:editar')
  @ApiOperation({
    operationId: 'salvarConfiguracaoDaNutricao',
    summary: 'Salva a agenda da nutricionista.',
  })
  @ApiOkResponse({ type: ConfiguracaoDaAgendaDeNutricaoDto })
  salvarNutricao(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: ConfiguracaoDeNutricaoDto,
  ): Promise<ConfiguracaoDaAgendaDeNutricaoDto> {
    return this.agenda.salvar({ usuarioId: sessao.sujeitoId }, { ...corpo });
  }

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

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UseFilters,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import {
  RequireModule,
  RequirePermission,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import { ConexoesMeta } from '../../../integracoes/application/conexoes-meta';
import { NOMES_DOS_CANAIS } from '../../../integracoes/domain/meta';
import { ehDataCivil } from '../../../alunos/domain/datas';
import { Artes } from '../../application/artes';
import { ConfiguracoesDoMarketing } from '../../application/configuracoes';
import { Publicacoes } from '../../application/publicacoes';
import { ResultadosDoMarketing } from '../../application/resultados';
import { CATALOGO_DE_ARTES } from '../../domain/arte';
import { DadosDoMarketingInvalidosError } from '../../domain/erros';
import {
  type DadosDaPublicacao,
  FORMATOS_DO_CANAL,
  MODELOS_DE_ARTE,
  type Publicacao,
} from '../../domain/publicacao';
import { ErrosDoMarketingFilter, executor, uuid } from './comum';
import {
  AgendaDaSemanaDto,
  AgendamentoDto,
  CanalDoMarketingDto,
  ConfiguracaoDoMarketingDto,
  ConfiguracaoDoMarketingLidaDto,
  ConsultaDaAgendaDto,
  ConsultaDePublicacoesDto,
  ConsultaDeResultadosDto,
  ContatoCriadoDto,
  DadosDaPublicacaoDto,
  LegendaSugeridaDto,
  ModeloDeArteDto,
  NovoContatoDto,
  PaginaDePublicacoesDto,
  PedidoDeLegendaDto,
  PublicacaoDto,
  ResultadosDoMesDto,
} from './dto';

const dadosDaPublicacao = (corpo: DadosDaPublicacaoDto): DadosDaPublicacao => ({
  modeloDeArte: corpo.modeloDeArte,
  titulo: corpo.titulo,
  texto: corpo.texto,
  legenda: corpo.legenda,
  legendas: { ...corpo.legendas },
  canais: corpo.canais,
  imagemChave: corpo.imagemChave ?? null,
  usarIdentidade: corpo.usarIdentidade,
});

/**
 * Módulo Marketing no painel (T31a): publicações, configurações e resultados. Com o módulo desligado,
 * toda rota responde 404. Aprovar e recusar publicação pede `marketing:editar` (o gerente).
 */
@ApiTags('marketing')
@UseFilters(ErrosDoMarketingFilter)
@RequireModule('marketing')
@Controller('marketing')
export class MarketingController {
  constructor(
    private readonly publicacoes: Publicacoes,
    private readonly artes: Artes,
    private readonly configuracoes: ConfiguracoesDoMarketing,
    private readonly resultados: ResultadosDoMarketing,
    private readonly conexoes: ConexoesMeta,
  ) {}

  @Get('canais')
  @RequirePermission('marketing:ver')
  @ApiOperation({
    operationId: 'canaisDoMarketing',
    summary:
      'Estado das contas na Meta, só leitura (conectar é em Configurações, na `ConexoesMeta`).',
  })
  @ApiOkResponse({ type: [CanalDoMarketingDto] })
  async canais(): Promise<CanalDoMarketingDto[]> {
    return (await this.conexoes.estados()).map(({ canal, estado, contaNome }) => ({
      canal,
      nome: NOMES_DOS_CANAIS[canal],
      estado,
      contaNome,
      formatos: [...FORMATOS_DO_CANAL[canal]],
    }));
  }

  @Get('modelos-de-arte')
  @RequirePermission('marketing:ver')
  @ApiOperation({ operationId: 'modelosDeArte', summary: 'Os modelos de arte e as cores.' })
  @ApiOkResponse({ type: [ModeloDeArteDto] })
  modelosDeArte(): ModeloDeArteDto[] {
    return MODELOS_DE_ARTE.map((chave) => ({ chave, ...CATALOGO_DE_ARTES[chave] }));
  }

  // ---------- Publicações ----------

  @Get('publicacoes')
  @RequirePermission('marketing:ver')
  @ApiOperation({
    operationId: 'publicacoesDoMarketing',
    summary: 'Publicações por cursor, da mais nova à mais antiga.',
  })
  @ApiOkResponse({ type: PaginaDePublicacoesDto })
  async listar(@Query() consulta: ConsultaDePublicacoesDto): Promise<PaginaDePublicacoesDto> {
    const pagina = await this.publicacoes.listar(
      { ...(consulta.situacao ? { situacao: consulta.situacao } : {}) },
      { limite: consulta.limite, cursor: consulta.cursor },
    );
    const itens: PublicacaoDto[] = [];
    for (const publicacao of pagina.itens) {
      itens.push(await this.dto(publicacao));
    }
    return { itens, proximoCursor: pagina.proximoCursor };
  }

  @Get('publicacoes/:id')
  @RequirePermission('marketing:ver')
  @ApiOperation({ operationId: 'publicacaoDoMarketing', summary: 'Uma publicação.' })
  @ApiOkResponse({ type: PublicacaoDto })
  @ApiNotFoundResponse()
  async obter(@Param('id', uuid) id: string): Promise<PublicacaoDto> {
    return this.dto(await this.publicacoes.obter(id));
  }

  @Post('publicacoes')
  @RequirePermission('marketing:criar')
  @ApiOperation({
    operationId: 'criarPublicacao',
    summary: 'Cria o rascunho e renderiza a arte no servidor.',
  })
  @ApiCreatedResponse({ type: PublicacaoDto })
  async criar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: DadosDaPublicacaoDto,
  ): Promise<PublicacaoDto> {
    return this.dto(await this.publicacoes.criar(executor(sessao), dadosDaPublicacao(corpo)));
  }

  @Put('publicacoes/:id')
  @RequirePermission('marketing:editar')
  @ApiOperation({
    operationId: 'editarPublicacao',
    summary: 'Edita e refaz a arte; volta a rascunho e perde a aprovação.',
  })
  @ApiOkResponse({ type: PublicacaoDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Já publicada.' })
  async editar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: DadosDaPublicacaoDto,
  ): Promise<PublicacaoDto> {
    return this.dto(await this.publicacoes.editar(executor(sessao), id, dadosDaPublicacao(corpo)));
  }

  @Delete('publicacoes/:id')
  @HttpCode(204)
  @RequirePermission('marketing:excluir')
  @ApiOperation({ operationId: 'excluirPublicacao', summary: 'Exclui o que ainda não saiu.' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Já publicada.' })
  excluir(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    return this.publicacoes.excluir(executor(sessao), id);
  }

  @Post('publicacoes/:id/publicar')
  @HttpCode(200)
  @RequirePermission('marketing:criar')
  @ApiOperation({
    operationId: 'publicar',
    summary:
      '"Publicar agora" ou "Agendar". Com aprovação obrigatória, volta `aguardando_aprovacao`.',
  })
  @ApiOkResponse({ type: PublicacaoDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Canal desconectado ou situação que não permite publicar.' })
  async publicar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: AgendamentoDto,
  ): Promise<PublicacaoDto> {
    return this.dto(
      await this.publicacoes.pedirPublicacao(
        executor(sessao),
        id,
        corpo.agendarPara ? new Date(corpo.agendarPara) : undefined,
      ),
    );
  }

  @Post('publicacoes/:id/aprovar')
  @HttpCode(200)
  @RequirePermission('marketing:editar')
  @ApiOperation({
    operationId: 'aprovarPublicacao',
    summary: 'Aprovação do gerente: publica na hora ou mantém o agendamento.',
  })
  @ApiOkResponse({ type: PublicacaoDto })
  @ApiConflictResponse({ description: 'Não há aprovação pendente.' })
  async aprovar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<PublicacaoDto> {
    return this.dto(await this.publicacoes.aprovar(executor(sessao), id));
  }

  @Post('publicacoes/:id/recusar')
  @HttpCode(200)
  @RequirePermission('marketing:editar')
  @ApiOperation({ operationId: 'recusarPublicacao', summary: 'Devolve a rascunho.' })
  @ApiOkResponse({ type: PublicacaoDto })
  @ApiConflictResponse({ description: 'Não há aprovação pendente.' })
  async recusar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<PublicacaoDto> {
    return this.dto(await this.publicacoes.recusar(executor(sessao), id));
  }

  @Post('legendas')
  @HttpCode(200)
  @RequirePermission('marketing:criar')
  @ApiOperation({ operationId: 'sugerirLegenda', summary: '"Sugerir legenda com IA".' })
  @ApiOkResponse({ type: LegendaSugeridaDto })
  async sugerirLegenda(@Body() corpo: PedidoDeLegendaDto): Promise<LegendaSugeridaDto> {
    return { legenda: await this.publicacoes.sugerirLegenda({ ...corpo }) };
  }

  // ---------- Resultados e contatos ----------

  @Get('resultados')
  @RequirePermission('marketing:ver')
  @ApiOperation({
    operationId: 'resultadosDoMarketing',
    summary: 'KPIs e resultados por publicação e canal no mês (MktResultados).',
  })
  @ApiOkResponse({ type: ResultadosDoMesDto })
  doMes(@Query() consulta: ConsultaDeResultadosDto): Promise<ResultadosDoMesDto> {
    return this.resultados.doMes(consulta.mes);
  }

  @Post('resultados/atualizacao')
  @HttpCode(200)
  @RequirePermission('marketing:editar')
  @ApiOperation({
    operationId: 'atualizarMetricasDoMarketing',
    summary: 'Relê alcance e cliques das publicações do mês (a rotina relê de hora em hora).',
  })
  @ApiOkResponse({ type: ResultadosDoMesDto })
  async atualizarMetricas(@Query() consulta: ConsultaDeResultadosDto): Promise<ResultadosDoMesDto> {
    for (const id of await this.resultados.publicadasDoMes(consulta.mes)) {
      await this.publicacoes.atualizarMetricas(id);
    }
    return this.resultados.doMes(consulta.mes);
  }

  @Get('agenda')
  @RequirePermission('marketing:ver')
  @ApiOperation({
    operationId: 'agendaDoMarketing',
    summary: 'Publicações e mensagens da semana, de segunda a domingo.',
  })
  @ApiOkResponse({ type: AgendaDaSemanaDto })
  async agenda(@Query() consulta: ConsultaDaAgendaDto): Promise<AgendaDaSemanaDto> {
    const dia = consulta.semana;
    if (dia !== undefined && !ehDataCivil(dia)) {
      throw new DadosDoMarketingInvalidosError('Data inválida.');
    }
    const agenda = await this.resultados.agenda(dia && ehDataCivil(dia) ? dia : undefined);
    return {
      ...agenda,
      itens: agenda.itens.map((item) => ({ ...item, quando: item.quando.toISOString() })),
    };
  }

  @Post('contatos')
  @RequirePermission('marketing:criar')
  @ApiOperation({
    operationId: 'registrarContatoDoMarketing',
    summary: 'Novo contato vindo do marketing: cria o lead no CRM com origem `marketing`.',
  })
  @ApiCreatedResponse({ type: ContatoCriadoDto })
  async registrarContato(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: NovoContatoDto,
  ): Promise<ContatoCriadoDto> {
    const lead = await this.resultados.registrarContato(executor(sessao), { ...corpo });
    return { leadId: lead.id };
  }

  // ---------- Configurações ----------

  @Get('configuracoes')
  @RequirePermission('marketing:ver')
  @ApiOperation({ operationId: 'configuracaoDoMarketing', summary: 'Aba Configurações.' })
  @ApiOkResponse({ type: ConfiguracaoDoMarketingLidaDto })
  async configuracao(): Promise<ConfiguracaoDoMarketingLidaDto> {
    return { ...(await this.configuracoes.obter()), somenteQuemAceitou: true };
  }

  @Put('configuracoes')
  @RequirePermission('marketing:editar')
  @ApiOperation({
    operationId: 'salvarConfiguracaoDoMarketing',
    summary: 'Identidade das artes, regras de envio, aprovação e padrões.',
  })
  @ApiOkResponse({ type: ConfiguracaoDoMarketingLidaDto })
  async salvarConfiguracao(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: ConfiguracaoDoMarketingDto,
  ): Promise<ConfiguracaoDoMarketingLidaDto> {
    const salva = await this.configuracoes.salvar(executor(sessao), {
      regras: { ...corpo.regras },
      identidade: { ...corpo.identidade },
    });
    return { ...salva, somenteQuemAceitou: true };
  }

  private async dto(publicacao: Publicacao): Promise<PublicacaoDto> {
    return {
      id: publicacao.id,
      modeloDeArte: publicacao.modeloDeArte,
      titulo: publicacao.titulo,
      texto: publicacao.texto,
      legenda: publicacao.legenda,
      legendas: publicacao.legendas,
      canais: publicacao.canais,
      imagemChave: publicacao.imagemChave,
      usarIdentidade: publicacao.usarIdentidade,
      arteFeedUrl: await this.artes.url(publicacao.arteFeedChave),
      arteStoriesUrl: await this.artes.url(publicacao.arteStoriesChave),
      situacao: publicacao.situacao,
      agendadaPara: publicacao.agendadaPara?.toISOString() ?? null,
      publicadaEm: publicacao.publicadaEm?.toISOString() ?? null,
      enviadaParaAprovacaoEm: publicacao.enviadaParaAprovacaoEm?.toISOString() ?? null,
      aprovadaEm: publicacao.aprovadaEm?.toISOString() ?? null,
      entregas: publicacao.entregas.map(({ idExterno, ...entrega }) => ({
        ...entrega,
        publicada: idExterno !== null,
      })),
      criadoEm: publicacao.criadoEm.toISOString(),
    };
  }
}

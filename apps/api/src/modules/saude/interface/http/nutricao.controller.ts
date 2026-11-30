import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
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
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ehDataCivil } from '../../../alunos/domain/datas';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import {
  RequireModule,
  RequirePermission,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import { type ConsultaAberta, Consultas } from '../../application/consultas';
import { PainelDaNutricao } from '../../application/painel-da-nutricao';
import { type PlanoAberto, PlanosAlimentares } from '../../application/planos-alimentares';
import {
  ConsultaDaSemanaQueryDto,
  ConsultaDeNutricaoAbertaDto,
  ConsultaDeNutricaoDto,
  ConsultaDePlanosQueryDto,
  CriadoDto,
  DiaQueryDto,
  GradeDeNutricaoDto,
  HorarioDaConsultaDto,
  HorariosLivresDto,
  NovaConsultaDto,
  NovoPlanoAlimentarDto,
  PaginaDePlanosAlimentaresDto,
  PagamentoDeConsultaDto,
  PagamentoRegistradoDaConsultaDto,
  PlanoAlimentarAbertoDto,
  ResumoDaNutricaoDto,
  SituacaoDoPlanoAlimentarDto,
} from './dto-da-nutricao';
import { ErrosDaSaudeFilter } from './erros.filter';

const uuid = new ParseUUIDPipe({ version: '4' });
const PLANOS_POR_PAGINA = 4;

const consultaDto = (consulta: ConsultaAberta): ConsultaDeNutricaoAbertaDto => ({
  ...consulta,
  checkInEm: consulta.checkInEm?.toISOString() ?? null,
});

const planoDto = (plano: PlanoAberto): PlanoAlimentarAbertoDto => ({
  id: plano.id,
  alunoId: plano.alunoId,
  alunoNome: plano.alunoNome,
  profissionalNome: plano.profissionalNome,
  situacao: plano.situacao,
  objetivo: plano.objetivo,
  kcal: plano.kcal,
  orientacoes: plano.orientacoes,
  criadoEm: plano.criadoEm.toISOString(),
  enviadoEm: plano.enviadoEm?.toISOString() ?? null,
});

/**
 * Nutrição no painel (T30b): indicadores, agenda e consultas. Com o módulo desligado, toda rota
 * responde 404. A agenda não traz dado de saúde (`saude:ver`); os planos alimentares têm controller
 * próprio.
 */
@ApiTags('saude')
@UseFilters(ErrosDaSaudeFilter)
@RequireModule('saude')
@Controller('saude/nutricao')
export class NutricaoController {
  constructor(
    private readonly painel: PainelDaNutricao,
    private readonly consultas: Consultas,
  ) {}

  @Get('resumo')
  @RequirePermission('saude:ver')
  @ApiOperation({ operationId: 'resumoDaNutricao', summary: 'Os indicadores da tela Nutrição.' })
  @ApiOkResponse({ type: ResumoDaNutricaoDto })
  resumo(): Promise<ResumoDaNutricaoDto> {
    return this.painel.resumo();
  }

  @Get('agenda')
  @RequirePermission('saude:ver')
  @ApiOperation({ operationId: 'agendaDaNutricionista', summary: 'A grade de uma semana.' })
  @ApiOkResponse({ type: GradeDeNutricaoDto })
  agenda(@Query() consulta: ConsultaDaSemanaQueryDto): Promise<GradeDeNutricaoDto> {
    const { semana } = consulta;
    return this.painel.grade(semana && ehDataCivil(semana) ? semana : undefined);
  }

  @Get('horarios')
  @RequirePermission('saude:ver')
  @ApiOperation({ operationId: 'horariosLivresDaNutricao', summary: 'Os horários livres do dia.' })
  @ApiOkResponse({ type: HorariosLivresDto })
  async horarios(@Query() consulta: DiaQueryDto): Promise<HorariosLivresDto> {
    return { horarios: await this.consultas.horariosLivres(consulta.data) };
  }

  @Get('consultas')
  @RequirePermission('saude:ver')
  @ApiOperation({ operationId: 'consultasAgendadas', summary: 'As próximas consultas em aberto.' })
  @ApiOkResponse({ type: [ConsultaDeNutricaoDto] })
  proximas(): Promise<ConsultaDeNutricaoDto[]> {
    return this.consultas.proximas();
  }

  @Get('consultas/:id')
  @RequirePermission('saude:ver')
  @ApiOperation({ operationId: 'abrirConsultaDeNutricao', summary: '"Abrir": a consulta.' })
  @ApiOkResponse({ type: ConsultaDeNutricaoAbertaDto })
  @ApiNotFoundResponse()
  async abrir(@Param('id', uuid) id: string): Promise<ConsultaDeNutricaoAbertaDto> {
    return consultaDto(await this.consultas.abrir(id));
  }

  @Post('consultas')
  @RequirePermission('saude:criar')
  @ApiOperation({ operationId: 'agendarConsulta', summary: 'Agenda uma consulta (confirmada).' })
  @ApiCreatedResponse({ type: CriadoDto })
  @ApiConflictResponse({ description: 'Horário ocupado ou fora da agenda (`motivo`).' })
  agendar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: NovaConsultaDto,
  ): Promise<CriadoDto> {
    return this.consultas.agendar({ executor: { usuarioId: sessao.sujeitoId } }, { ...corpo });
  }

  @Put('consultas/:id/horario')
  @HttpCode(204)
  @RequirePermission('saude:editar')
  @ApiOperation({ operationId: 'remarcarConsulta', summary: 'Muda o dia e o horário.' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'Horário ocupado ou fora da agenda (`motivo`).' })
  async remarcar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: HorarioDaConsultaDto,
  ): Promise<void> {
    await this.consultas.remarcar({ executor: { usuarioId: sessao.sujeitoId } }, id, { ...corpo });
  }

  @Post('consultas/:id/confirmacao')
  @HttpCode(204)
  @RequirePermission('saude:editar')
  @ApiOperation({ operationId: 'confirmarConsulta', summary: '"Aguardando" vira "Confirmada".' })
  @ApiNoContentResponse()
  @ApiConflictResponse()
  async confirmar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    await this.consultas.confirmar({ usuarioId: sessao.sujeitoId }, id);
  }

  @Post('consultas/:id/presenca')
  @HttpCode(204)
  @RequirePermission('saude:editar')
  @ApiOperation({ operationId: 'registrarPresencaNaConsulta', summary: 'Check-in: "Realizada".' })
  @ApiNoContentResponse()
  @ApiConflictResponse()
  async presenca(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    await this.consultas.registrarPresenca({ usuarioId: sessao.sujeitoId }, id);
  }

  @Post('consultas/:id/cancelamento')
  @HttpCode(204)
  @RequirePermission('saude:editar')
  @ApiOperation({
    operationId: 'cancelarConsulta',
    summary: 'Cancela pela equipe (não gera falta).',
  })
  @ApiNoContentResponse()
  @ApiConflictResponse()
  async cancelar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    await this.consultas.cancelar({ executor: { usuarioId: sessao.sujeitoId } }, id);
  }

  @Post('consultas/:id/pagamento')
  @RequirePermission('financeiro:criar')
  @ApiOperation({
    operationId: 'receberConsulta',
    summary: 'Pagamento no balcão, de origem `nutricao`, atribuído à nutricionista.',
  })
  @ApiCreatedResponse({ type: PagamentoRegistradoDaConsultaDto })
  @ApiConflictResponse({ description: 'Já paga ou cancelada.' })
  receber(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: PagamentoDeConsultaDto,
  ): Promise<PagamentoRegistradoDaConsultaDto> {
    return this.consultas.receber({ usuarioId: sessao.sujeitoId }, id, { ...corpo });
  }
}

/**
 * Planos alimentares (T30b): dado de saúde. Ler exige a mesma permissão das avaliações, a que a aba
 * Configurações chama de "Quem pode ver"; cada leitura vai para o log de acesso.
 */
@ApiTags('saude')
@UseFilters(ErrosDaSaudeFilter)
@RequireModule('saude')
@Controller('saude/nutricao/planos')
export class PlanosAlimentaresController {
  constructor(private readonly planos: PlanosAlimentares) {}

  @Get()
  @RequirePermission('saude:avaliacoes:ver')
  @ApiOperation({
    operationId: 'listarPlanosAlimentares',
    summary: 'O plano atual de cada aluno; cada aluno exibido vai para o log de acesso.',
  })
  @ApiOkResponse({ type: PaginaDePlanosAlimentaresDto })
  listar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Query() consulta: ConsultaDePlanosQueryDto,
  ): Promise<PaginaDePlanosAlimentaresDto> {
    return this.planos.listar(
      sessao.sujeitoId,
      consulta.limite ?? PLANOS_POR_PAGINA,
      consulta.cursor,
    );
  }

  @Get(':id')
  @RequirePermission('saude:avaliacoes:ver')
  @ApiOperation({ operationId: 'abrirPlanoAlimentar', summary: 'O plano inteiro (vai ao log).' })
  @ApiOkResponse({ type: PlanoAlimentarAbertoDto })
  @ApiNotFoundResponse()
  @ApiUnprocessableEntityResponse({ description: 'O aluno retirou a autorização.' })
  async abrir(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<PlanoAlimentarAbertoDto> {
    return planoDto(await this.planos.abrir(sessao.sujeitoId, id));
  }

  @Post()
  @RequirePermission('saude:criar')
  @ApiOperation({
    operationId: 'criarPlanoAlimentar',
    summary: 'Cria o plano (arquiva o anterior); exige a autorização do aluno.',
  })
  @ApiCreatedResponse({ type: CriadoDto })
  @ApiUnprocessableEntityResponse({ description: 'Sem a autorização do aluno.' })
  criar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: NovoPlanoAlimentarDto,
  ): Promise<CriadoDto> {
    return this.planos.criar({ usuarioId: sessao.sujeitoId }, { ...corpo });
  }

  @Put(':id/situacao')
  @HttpCode(204)
  @RequirePermission('saude:editar')
  @ApiOperation({ operationId: 'definirSituacaoDoPlano', summary: '"Ativo" ou "Revisar".' })
  @ApiNoContentResponse()
  async situacao(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: SituacaoDoPlanoAlimentarDto,
  ): Promise<void> {
    await this.planos.definirSituacao({ usuarioId: sessao.sujeitoId }, id, corpo.situacao);
  }

  @Post(':id/envio')
  @HttpCode(204)
  @RequirePermission('saude:editar')
  @ApiOperation({ operationId: 'enviarPlanoAlimentar', summary: 'Envia o plano ao app.' })
  @ApiNoContentResponse()
  async enviar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    await this.planos.enviarAoApp({ usuarioId: sessao.sujeitoId }, id);
  }
}

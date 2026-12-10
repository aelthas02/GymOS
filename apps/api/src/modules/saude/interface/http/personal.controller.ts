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
import { PacotesDePersonal } from '../../application/pacotes';
import { PainelDoPersonal } from '../../application/painel-do-personal';
import { SessoesDePersonal } from '../../application/sessoes';
import { CriadoDto } from './dto-da-nutricao';
import {
  CancelamentoDaSessaoDto,
  ConsultaDePacotesQueryDto,
  HorarioDaSessaoDto,
  NovaSessaoDto,
  PacoteRecebidoDto,
  PacoteVendidoDto,
  PaginaDePacotesDto,
  ProfessorDoPersonalDto,
  RecebimentoDoPacoteDto,
  ResumoDoPersonalDto,
  SessaoDePersonalAbertaDto,
  SessaoDePersonalDto,
  VendaDePacoteDto,
} from './dto-do-personal';
import { ErrosDaSaudeFilter } from './erros.filter';

const uuid = new ParseUUIDPipe({ version: '4' });
const PACOTES_POR_PAGINA = 4;

/** Personal trainer no painel (T30c). Com o módulo desligado, toda rota responde 404. */
@ApiTags('saude')
@UseFilters(ErrosDaSaudeFilter)
@RequireModule('saude')
@Controller('saude/personal')
export class PersonalController {
  constructor(
    private readonly painel: PainelDoPersonal,
    private readonly sessoes: SessoesDePersonal,
    private readonly pacotes: PacotesDePersonal,
  ) {}

  @Get('resumo')
  @RequirePermission('saude:ver')
  @ApiOperation({ operationId: 'resumoDoPersonal', summary: 'Os quatro indicadores da aba.' })
  @ApiOkResponse({ type: ResumoDoPersonalDto })
  resumo(): Promise<ResumoDoPersonalDto> {
    return this.painel.resumo();
  }

  @Get('professores')
  @RequirePermission('saude:ver')
  @ApiOperation({ operationId: 'professoresDoPersonal', summary: 'Os professores ativos.' })
  @ApiOkResponse({ type: [ProfessorDoPersonalDto] })
  professores(): Promise<ProfessorDoPersonalDto[]> {
    return this.sessoes.professores();
  }

  @Get('sessoes')
  @RequirePermission('saude:ver')
  @ApiOperation({ operationId: 'sessoesDePersonal', summary: 'As próximas sessões em aberto.' })
  @ApiOkResponse({ type: [SessaoDePersonalDto] })
  proximas(): Promise<SessaoDePersonalDto[]> {
    return this.sessoes.proximas();
  }

  @Get('sessoes/:id')
  @RequirePermission('saude:ver')
  @ApiOperation({ operationId: 'abrirSessaoDePersonal', summary: 'A sessão e o pacote dela.' })
  @ApiOkResponse({ type: SessaoDePersonalAbertaDto })
  @ApiNotFoundResponse()
  abrir(@Param('id', uuid) id: string): Promise<SessaoDePersonalAbertaDto> {
    return this.sessoes.abrir(id);
  }

  @Post('sessoes')
  @RequirePermission('saude:criar')
  @ApiOperation({
    operationId: 'agendarSessaoDePersonal',
    summary: 'Agenda a sessão e a tira do pacote do aluno.',
  })
  @ApiCreatedResponse({ type: CriadoDto })
  @ApiConflictResponse({ description: 'Sem pacote pago, professor ocupado ou horário (`motivo`).' })
  agendar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: NovaSessaoDto,
  ): Promise<CriadoDto> {
    return this.sessoes.agendar({ executor: { usuarioId: sessao.sujeitoId } }, { ...corpo });
  }

  @Post('sessoes/:id/confirmacao')
  @HttpCode(204)
  @RequirePermission('saude:editar')
  @ApiOperation({ operationId: 'confirmarSessaoDePersonal', summary: 'Confirma o pedido.' })
  @ApiNoContentResponse()
  @ApiConflictResponse()
  async confirmar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    await this.sessoes.confirmar({ usuarioId: sessao.sujeitoId }, id);
  }

  @Post('sessoes/:id/presenca')
  @HttpCode(204)
  @RequirePermission('saude:editar')
  @ApiOperation({
    operationId: 'registrarPresencaNaSessao',
    summary: 'A sessão passa a "Realizada".',
  })
  @ApiNoContentResponse()
  @ApiConflictResponse()
  async presenca(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    await this.sessoes.registrarPresenca({ usuarioId: sessao.sujeitoId }, id);
  }

  @Post('sessoes/:id/remarcacao')
  @HttpCode(204)
  @RequirePermission('saude:editar')
  @ApiOperation({
    operationId: 'remarcarSessaoDePersonal',
    summary: 'Muda o dia, o horário e, se quiser, o professor; avisa o aluno e o professor.',
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({
    description: 'Professor ou aluno ocupado, validade ou horário (`motivo`).',
  })
  async remarcar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: HorarioDaSessaoDto,
  ): Promise<void> {
    await this.sessoes.remarcar({ executor: { usuarioId: sessao.sujeitoId } }, id, { ...corpo });
  }

  @Post('sessoes/:id/cancelamento')
  @HttpCode(200)
  @RequirePermission('saude:editar')
  @ApiOperation({
    operationId: 'cancelarSessaoDePersonal',
    summary: 'Cancela; pela equipe, a sessão sempre volta ao pacote.',
  })
  @ApiOkResponse({ type: CancelamentoDaSessaoDto })
  @ApiConflictResponse()
  cancelar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<CancelamentoDaSessaoDto> {
    return this.sessoes.cancelar({ executor: { usuarioId: sessao.sujeitoId } }, id);
  }

  @Get('pacotes')
  @RequirePermission('saude:ver')
  @ApiOperation({
    operationId: 'pacotesDeSessoes',
    summary: 'Os pacotes na validade, do que vence primeiro, por cursor.',
  })
  @ApiOkResponse({ type: PaginaDePacotesDto })
  listar(@Query() consulta: ConsultaDePacotesQueryDto): Promise<PaginaDePacotesDto> {
    return this.pacotes.listar(PACOTES_POR_PAGINA, consulta.cursor);
  }

  @Post('pacotes')
  @RequirePermission('financeiro:criar')
  @ApiOperation({
    operationId: 'venderPacoteDeSessoes',
    summary: 'Cria a cobrança (origem `personal`); o pacote vale depois do pagamento.',
  })
  @ApiCreatedResponse({ type: PacoteVendidoDto })
  vender(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: VendaDePacoteDto,
  ): Promise<PacoteVendidoDto> {
    return this.pacotes.vender({ usuarioId: sessao.sujeitoId }, { ...corpo });
  }

  @Post('pacotes/:id/recebimento')
  @RequirePermission('financeiro:criar')
  @ApiOperation({
    operationId: 'receberPacoteNoBalcao',
    summary:
      'Pacote não pago recebido no balcão (dinheiro, PIX ou maquininha): baixa avulsa de origem `personal`, atribuída ao professor; o pacote passa a valer.',
  })
  @ApiCreatedResponse({ type: PacoteRecebidoDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'O pacote não espera pagamento.' })
  receber(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: RecebimentoDoPacoteDto,
  ): Promise<PacoteRecebidoDto> {
    return this.pacotes.receberNoBalcao({ usuarioId: sessao.sujeitoId }, id, { ...corpo });
  }

  @Post('pacotes/:id/cancelamento')
  @HttpCode(204)
  @RequirePermission('financeiro:criar')
  @ApiOperation({
    operationId: 'cancelarVendaDePacote',
    summary: 'Desiste de um pacote ainda não pago e cancela a cobrança.',
  })
  @ApiNoContentResponse()
  @ApiConflictResponse()
  async cancelarVenda(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    await this.pacotes.cancelarVenda({ usuarioId: sessao.sujeitoId }, id);
  }
}

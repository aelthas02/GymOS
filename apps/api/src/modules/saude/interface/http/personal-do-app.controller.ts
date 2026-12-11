import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
  Autenticado,
  RequireModule,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import { PacotesDePersonal } from '../../application/pacotes';
import { PainelDoPersonal } from '../../application/painel-do-personal';
import { SessoesDePersonal } from '../../application/sessoes';
import { CriadoDto } from './dto-da-nutricao';
import {
  CancelamentoDaSessaoDto,
  HorarioDaSessaoDto,
  PacoteRecebidoDto,
  PagarPacoteComCartaoDto,
  PersonalNoAppDto,
} from './dto-do-personal';
import { ErrosDaSaudeFilter } from './erros.filter';

/** Personal no app do aluno (T34): sessões restantes, agendar e cancelar. */
@ApiTags('saude')
@UseFilters(ErrosDaSaudeFilter)
@RequireModule('saude')
@Controller('app/saude/personal')
export class PersonalDoAppController {
  constructor(
    private readonly painel: PainelDoPersonal,
    private readonly sessoes: SessoesDePersonal,
    private readonly pacotes: PacotesDePersonal,
  ) {}

  @Post('pacotes/:id/cartao')
  @HttpCode(200)
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'pagarPacoteComCartaoNoApp',
    summary: 'Paga na hora, com um cartão salvo, o pacote que espera pagamento (até 3x).',
  })
  @ApiOkResponse({ type: PacoteRecebidoDto })
  @ApiNotFoundResponse({ description: 'Pacote ou cartão não encontrado.' })
  @ApiConflictResponse({ description: 'Pacote já pago, cartão vencido ou recusado.' })
  pagarComCartao(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() corpo: PagarPacoteComCartaoDto,
  ): Promise<PacoteRecebidoDto> {
    return this.pacotes.pagarComCartao(sessao.sujeitoId, id, {
      cartaoId: corpo.cartaoId,
      parcelas: corpo.parcelas ?? 1,
    });
  }

  @Get()
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'personalNoApp',
    summary: 'Sessões restantes, pacotes, próximas sessões e professores.',
  })
  @ApiOkResponse({ type: PersonalNoAppDto })
  obter(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<PersonalNoAppDto> {
    return this.painel.noApp(sessao.sujeitoId);
  }

  @Post('sessoes')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'agendarSessaoNoApp',
    summary: 'Agenda uma sessão; fica "Aguardando" a confirmação da equipe.',
  })
  @ApiCreatedResponse({ type: CriadoDto })
  @ApiConflictResponse({ description: 'Sem pacote pago, professor ocupado ou horário (`motivo`).' })
  agendar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: HorarioDaSessaoDto,
  ): Promise<CriadoDto> {
    return this.sessoes.agendar(
      { alunoId: sessao.sujeitoId },
      { ...corpo, alunoId: sessao.sujeitoId },
    );
  }

  @Patch('sessoes/:id')
  @HttpCode(204)
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'remarcarSessaoNoApp',
    summary: 'Remarca dentro do prazo de cancelamento; volta a "Aguardando" a confirmação.',
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Fora do prazo, horário ocupado ou validade (`motivo`).' })
  async remarcar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() corpo: HorarioDaSessaoDto,
  ): Promise<void> {
    await this.sessoes.remarcar({ alunoId: sessao.sujeitoId }, id, { ...corpo });
  }

  @Delete('sessoes/:id')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'cancelarSessaoNoApp',
    summary: 'Cancela; fora do prazo, a sessão é consumida (`sessaoDevolvida` falso).',
  })
  @ApiOkResponse({ type: CancelamentoDaSessaoDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  cancelar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<CancelamentoDaSessaoDto> {
    return this.sessoes.cancelar({ alunoId: sessao.sujeitoId }, id);
  }
}

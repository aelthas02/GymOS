import {
  Body,
  Controller,
  Delete,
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
} from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import {
  Autenticado,
  RequireModule,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import { Consultas } from '../../application/consultas';
import { PlanosAlimentares } from '../../application/planos-alimentares';
import {
  CancelamentoDaConsultaDto,
  CriadoDto,
  DiaQueryDto,
  HorarioDaConsultaDto,
  HorariosLivresDto,
  ProximaConsultaNoAppDto,
  UltimoPlanoAlimentarDto,
} from './dto-da-nutricao';
import { ErrosDaSaudeFilter } from './erros.filter';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Nutrição no app do aluno (T34): próxima consulta, agendar, remarcar, cancelar e o plano. */
@ApiTags('saude')
@UseFilters(ErrosDaSaudeFilter)
@RequireModule('saude')
@Controller('app/saude')
export class NutricaoDoAppController {
  constructor(
    private readonly consultas: Consultas,
    private readonly planos: PlanosAlimentares,
  ) {}

  @Get('consultas/proxima')
  @Autenticado('aluno')
  @ApiOperation({ operationId: 'proximaConsultaNoApp', summary: 'A próxima consulta, ou nulo.' })
  @ApiOkResponse({ type: ProximaConsultaNoAppDto })
  proxima(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<ProximaConsultaNoAppDto> {
    return this.consultas.proximaDoAluno(sessao.sujeitoId);
  }

  @Get('consultas/horarios')
  @Autenticado('aluno')
  @ApiOperation({ operationId: 'horariosDeConsultaNoApp', summary: 'Os horários livres do dia.' })
  @ApiOkResponse({ type: HorariosLivresDto })
  async horarios(@Query() consulta: DiaQueryDto): Promise<HorariosLivresDto> {
    return { horarios: await this.consultas.horariosLivres(consulta.data) };
  }

  @Post('consultas')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'agendarConsultaNoApp',
    summary: 'Agenda uma consulta; fica "Aguardando" a confirmação da equipe.',
  })
  @ApiCreatedResponse({ type: CriadoDto })
  @ApiConflictResponse({ description: 'Horário ocupado ou fora da agenda (`motivo`).' })
  agendar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: HorarioDaConsultaDto,
  ): Promise<CriadoDto> {
    return this.consultas.agendar(
      { alunoId: sessao.sujeitoId },
      { alunoId: sessao.sujeitoId, data: corpo.data, horario: corpo.horario },
    );
  }

  @Put('consultas/:id')
  @HttpCode(204)
  @Autenticado('aluno')
  @ApiOperation({ operationId: 'remarcarConsultaNoApp', summary: 'Remarca dentro do prazo.' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Fora do prazo, horário ocupado ou fora da agenda.' })
  async remarcar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: HorarioDaConsultaDto,
  ): Promise<void> {
    await this.consultas.remarcar({ alunoId: sessao.sujeitoId }, id, { ...corpo });
  }

  @Delete('consultas/:id')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'cancelarConsultaNoApp',
    summary: 'Cancela; fora do prazo, devolve `geraFalta`.',
  })
  @ApiOkResponse({ type: CancelamentoDaConsultaDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  cancelar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<CancelamentoDaConsultaDto> {
    return this.consultas.cancelar({ alunoId: sessao.sujeitoId }, id);
  }

  @Get('plano-alimentar')
  @Autenticado('aluno')
  @ApiOperation({ operationId: 'planoAlimentarNoApp', summary: 'O último plano enviado, ou nulo.' })
  @ApiOkResponse({ type: UltimoPlanoAlimentarDto })
  async plano(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<UltimoPlanoAlimentarDto> {
    const plano = await this.planos.noApp(sessao.sujeitoId);
    return {
      plano: plano?.enviadoEm
        ? {
            objetivo: plano.objetivo,
            kcal: plano.kcal,
            orientacoes: plano.orientacoes,
            profissionalNome: plano.profissionalNome,
            enviadoEm: plano.enviadoEm.toISOString(),
          }
        : null,
    };
  }
}

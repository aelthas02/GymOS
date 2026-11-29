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
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import {
  RequireModule,
  RequirePermission,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../../platform/domain/relogio';
import { AgendaDasAulas } from '../../application/agenda';
import { Aulas, type SubstituicaoDoDia } from '../../application/aulas';
import { Reservas } from '../../application/reservas';
import { AulaInvalidaError } from '../../domain/aula';
import {
  AulaDto,
  AulasCadastradasDto,
  AulasDeHojeDto,
  ConfiguracaoDeAulasDto,
  ConsultaDaGradeDto,
  DadosDaAulaDto,
  DetalheDaOcorrenciaDto,
  GradeDaSemanaDto,
  MinhaReservaDto,
  ProfessorDoDiaDto,
  ReservarParaAlunoDto,
} from './dto';
import { ErrosDasAulasFilter } from './erros.filter';
import { aulaDoDiaDto, aulaDto, DiaDaRota, minhaReservaDto } from './mapeamento';

const executor = (sessao: ReivindicacoesDoAcesso) => ({ usuarioId: sessao.sujeitoId });
const uuid = new ParseUUIDPipe({ version: '4' });
const DIA = { name: 'data', type: String, format: 'date' };

/** Módulo Aulas no painel (T28). Com o módulo desligado, toda rota responde 404. */
@ApiTags('aulas')
@UseFilters(ErrosDasAulasFilter)
@RequireModule('aulas')
@Controller('aulas')
export class AulasController {
  constructor(
    private readonly aulas: Aulas,
    private readonly reservas: Reservas,
    private readonly agenda: AgendaDasAulas,
    private readonly relogio: Relogio,
  ) {}

  @Get('grade')
  @RequirePermission('aulas:ver')
  @ApiOperation({
    operationId: 'gradeDeAulas',
    summary: 'A grade de uma semana, com ocupação e professor de cada aula (AulasGrade).',
  })
  @ApiOkResponse({ type: GradeDaSemanaDto })
  async grade(@Query() consulta: ConsultaDaGradeDto): Promise<GradeDaSemanaDto> {
    const grade = await this.aulas.grade(consulta.semana as DataCivil | undefined);
    return {
      ...grade,
      dias: grade.dias.map((d) => ({ ...d, aulas: d.aulas.map(aulaDoDiaDto) })),
    };
  }

  @Get('hoje')
  @RequirePermission('aulas:ver')
  @ApiOperation({ operationId: 'aulasDeHoje', summary: 'As aulas de hoje e a ocupação.' })
  @ApiOkResponse({ type: AulasDeHojeDto })
  async hoje(): Promise<AulasDeHojeDto> {
    return {
      data: this.relogio.hojeEm(FUSO_PADRAO),
      aulas: (await this.agenda.hoje()).map(aulaDoDiaDto),
    };
  }

  @Get('configuracoes')
  @RequirePermission('aulas:ver')
  @ApiOperation({ operationId: 'configuracaoDasAulas', summary: 'Regras das aulas.' })
  @ApiOkResponse({ type: ConfiguracaoDeAulasDto })
  configuracao(): Promise<ConfiguracaoDeAulasDto> {
    return this.aulas.configuracao();
  }

  @Put('configuracoes')
  @RequirePermission('aulas:editar')
  @ApiOperation({
    operationId: 'salvarConfiguracaoDasAulas',
    summary: 'Salva as regras de reserva, faltas, fila, avisos e presença (AulasConfig).',
  })
  @ApiOkResponse({ type: ConfiguracaoDeAulasDto })
  salvarConfiguracao(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: ConfiguracaoDeAulasDto,
  ): Promise<ConfiguracaoDeAulasDto> {
    return this.aulas.salvarConfiguracao(executor(sessao), { ...corpo });
  }

  @Get()
  @RequirePermission('aulas:ver')
  @ApiOperation({
    operationId: 'aulasCadastradas',
    summary: 'KPIs e a tabela das aulas, com a ocupação dos últimos 30 dias (AulasCadastradas).',
  })
  @ApiOkResponse({ type: AulasCadastradasDto })
  async cadastradas(): Promise<AulasCadastradasDto> {
    const { kpis, itens } = await this.aulas.cadastradas();
    return {
      kpis,
      itens: itens.map(({ aula, professorNome, ocupacao }) => ({
        ...aulaDto(aula),
        professorNome,
        ocupacao,
      })),
    };
  }

  @Post()
  @RequirePermission('aulas:criar')
  @ApiOperation({ operationId: 'cadastrarAula', summary: 'Nova aula na grade.' })
  @ApiCreatedResponse({ type: AulaDto })
  async criar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: DadosDaAulaDto,
  ): Promise<AulaDto> {
    return aulaDto(
      await this.aulas.criar(executor(sessao), {
        ...corpo,
        professorId: corpo.professorId ?? null,
      }),
    );
  }

  @Put(':id')
  @RequirePermission('aulas:editar')
  @ApiOperation({
    operationId: 'editarAula',
    summary: 'Edita a aula; ajusta as próximas reservas e avisa quem reservou.',
  })
  @ApiOkResponse({ type: AulaDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Menos vagas do que as reservas já feitas.' })
  async editar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: DadosDaAulaDto,
  ): Promise<AulaDto> {
    return aulaDto(
      await this.aulas.editar(executor(sessao), id, {
        ...corpo,
        professorId: corpo.professorId ?? null,
      }),
    );
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('aulas:excluir')
  @ApiOperation({
    operationId: 'excluirAula',
    summary: 'Tira a aula da grade, cancela as próximas reservas e avisa os alunos.',
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async excluir(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    await this.aulas.excluir(executor(sessao), id);
  }

  @Get(':id/ocorrencias/:data')
  @RequirePermission('aulas:ver')
  @ApiOperation({
    operationId: 'detalheDaAulaNoDia',
    summary: 'Quem reservou, quem veio e a lista de espera (AulasReservas).',
  })
  @ApiParam(DIA)
  @ApiOkResponse({ type: DetalheDaOcorrenciaDto })
  @ApiNotFoundResponse()
  async detalhe(
    @Param('id', uuid) id: string,
    @Param('data', DiaDaRota) data: DataCivil,
  ): Promise<DetalheDaOcorrenciaDto> {
    const { item, reservas } = await this.aulas.detalheDoDia(id, data);
    return {
      ...aulaDoDiaDto(item),
      hoje: data === this.relogio.hojeEm(FUSO_PADRAO),
      substituicao: item.ocorrencia?.semProfessor
        ? 'sem_professor'
        : item.ocorrencia?.professorSubstitutoId
          ? 'substituto'
          : 'padrao',
      presencaFechada: !!item.ocorrencia?.presencaFechadaEm,
      reservas: reservas.map(({ reserva, alunoNome, posicaoNaFila }) => ({
        id: reserva.id,
        alunoId: reserva.alunoId,
        alunoNome,
        situacao: reserva.situacao,
        posicaoNaFila,
        confirmarAte: reserva.confirmarAte?.toISOString() ?? null,
      })),
    };
  }

  @Put(':id/ocorrencias/:data/professor')
  @HttpCode(204)
  @RequirePermission('aulas:editar')
  @ApiOperation({
    operationId: 'definirProfessorDoDia',
    summary: 'Professor substituto, ou aula sem professor, só naquele dia.',
  })
  @ApiParam(DIA)
  @ApiNoContentResponse()
  async professorDoDia(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Param('data', DiaDaRota) data: DataCivil,
    @Body() corpo: ProfessorDoDiaDto,
  ): Promise<void> {
    let substituicao: SubstituicaoDoDia;
    if (corpo.tipo === 'substituto') {
      if (!corpo.professorId) {
        throw new AulaInvalidaError('Escolha o professor substituto.');
      }
      substituicao = { tipo: 'substituto', professorId: corpo.professorId };
    } else {
      substituicao = { tipo: corpo.tipo };
    }
    await this.aulas.definirProfessorDoDia(executor(sessao), id, data, substituicao);
  }

  @Post(':id/ocorrencias/:data/reservas')
  @RequirePermission('aulas:criar')
  @ApiOperation({
    operationId: 'reservarAulaParaAluno',
    summary: '"Reservar para aluno": reserva ou, com a aula lotada, entra na fila.',
  })
  @ApiParam(DIA)
  @ApiCreatedResponse({ type: MinhaReservaDto })
  @ApiConflictResponse({ description: 'Reserva recusada; `motivo` diz por quê.' })
  async reservar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) aulaId: string,
    @Param('data', DiaDaRota) data: DataCivil,
    @Body() corpo: ReservarParaAlunoDto,
  ): Promise<MinhaReservaDto> {
    return minhaReservaDto(
      await this.reservas.reservarParaAluno(executor(sessao), {
        aulaId,
        data,
        alunoId: corpo.alunoId,
      }),
    );
  }

  @Post('reservas/:id/presenca')
  @HttpCode(204)
  @RequirePermission('aulas:editar')
  @ApiOperation({ operationId: 'marcarPresencaNaAula', summary: '"Marcar presença".' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'Reserva cancelada, outro dia ou fila com a aula lotada.' })
  async presenca(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    await this.reservas.marcarPresenca(executor(sessao), id);
  }

  @Delete('reservas/:id')
  @HttpCode(204)
  @RequirePermission('aulas:editar')
  @ApiOperation({
    operationId: 'cancelarReservaPelaRecepcao',
    summary: 'Cancela a reserva sem penalidade e chama o próximo da fila.',
  })
  @ApiNoContentResponse()
  async cancelar(@Param('id', uuid) id: string): Promise<void> {
    await this.reservas.cancelar(id, { tipo: 'recepcao' });
  }
}

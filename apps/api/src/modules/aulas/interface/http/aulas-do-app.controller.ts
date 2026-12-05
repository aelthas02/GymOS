import {
  Controller,
  Delete,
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
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import {
  Autenticado,
  RequireModule,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import type { DataCivil } from '../../../platform/domain/relogio';
import { horarioEmSaoPaulo } from '../../application/agenda';
import { AulasDoAluno } from '../../application/app-do-aluno';
import { Reservas } from '../../application/reservas';
import {
  AulasDoAppDto,
  CancelamentoDeReservaDto,
  ConsultaDeAulasDoAppDto,
  MinhaReservaDto,
  ReservaDoAppDto,
} from './dto';
import { ErrosDasAulasFilter } from './erros.filter';
import { aulaDoDiaDto, DiaDaRota, minhaReservaDto } from './mapeamento';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Aulas no app do aluno (T34): listar, reservar (ou entrar na fila), confirmar e cancelar. */
@ApiTags('aulas')
@UseFilters(ErrosDasAulasFilter)
@RequireModule('aulas')
@Controller('app/aulas')
export class AulasDoAppController {
  constructor(
    private readonly doAluno: AulasDoAluno,
    private readonly reservas: Reservas,
  ) {}

  @Get()
  @Autenticado('aluno')
  @ApiOperation({ operationId: 'aulasDoDiaNoApp', summary: 'Aulas por dia e modalidade.' })
  @ApiOkResponse({ type: AulasDoAppDto })
  async doDia(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Query() consulta: ConsultaDeAulasDoAppDto,
  ): Promise<AulasDoAppDto> {
    const { data, bloqueadoAte, aulas, cancelarSemPenalidadeHoras, reservasNaSemana } =
      await this.doAluno.doDia(
        sessao.sujeitoId,
        consulta.data as DataCivil | undefined,
        consulta.modalidade,
      );
    return {
      cancelarSemPenalidadeHoras,
      reservasNaSemana,
      data,
      bloqueadoAte: bloqueadoAte?.toISOString() ?? null,
      aulas: aulas.map(({ item, incluidaNoPlano, reservaAberta, minhaReserva }) => ({
        ...aulaDoDiaDto(item),
        descricao: item.aula.descricao ?? null,
        modalidade: item.aula.modalidade,
        duracaoMinutos: item.aula.duracaoMinutos,
        vagasLivres: Math.max(0, item.aula.vagas - item.ocupadas),
        naFila: item.reservas.filter((reserva) => reserva.situacao === 'na_fila').length,
        exigeReserva: item.aula.exigirReserva,
        listaDeEspera: item.aula.listaDeEspera,
        incluidaNoPlano,
        reservaAberta,
        minhaReserva: minhaReserva ? minhaReservaDto(minhaReserva) : null,
      })),
    };
  }

  @Get('reservas')
  @Autenticado('aluno')
  @ApiOperation({ operationId: 'minhasReservasDeAula', summary: 'As próximas reservas.' })
  @ApiOkResponse({ type: [ReservaDoAppDto] })
  async minhas(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<ReservaDoAppDto[]> {
    return (await this.doAluno.minhasReservas(sessao.sujeitoId)).map(
      ({ reserva, nome, posicaoNaFila }) => ({
        id: reserva.id,
        situacao: reserva.situacao,
        posicaoNaFila,
        confirmarAte: reserva.confirmarAte?.toISOString() ?? null,
        posto: reserva.posto ?? null,
        aulaId: reserva.ocorrencia.aulaId,
        nome,
        data: reserva.ocorrencia.data,
        horario: horarioEmSaoPaulo(reserva.ocorrencia.inicio),
      }),
    );
  }

  @Post(':id/ocorrencias/:data/reserva')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'reservarAulaNoApp',
    summary: 'Reserva a vaga ou, com a aula lotada, entra na lista de espera.',
  })
  @ApiParam({ name: 'data', type: String, format: 'date' })
  @ApiCreatedResponse({ type: MinhaReservaDto })
  @ApiConflictResponse({ description: 'Reserva recusada; `motivo` diz por quê.' })
  async reservar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) aulaId: string,
    @Param('data', DiaDaRota) data: DataCivil,
  ): Promise<MinhaReservaDto> {
    return minhaReservaDto(
      await this.reservas.reservar({ aulaId, data, alunoId: sessao.sujeitoId, origem: 'app' }),
    );
  }

  @Post('reservas/:id/confirmar')
  @HttpCode(200)
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'confirmarVagaDeAula',
    summary: 'Confirma a vaga liberada para o primeiro da fila.',
  })
  @ApiOkResponse({ type: MinhaReservaDto })
  @ApiConflictResponse({ description: 'O prazo acabou ou não há vaga chamada.' })
  async confirmar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<MinhaReservaDto> {
    return minhaReservaDto(await this.reservas.confirmar(id, sessao.sujeitoId));
  }

  @Delete('reservas/:id')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'cancelarReservaNoApp',
    summary: 'Cancela a reserva ou sai da fila; fora do prazo conta falta.',
  })
  @ApiOkResponse({ type: CancelamentoDeReservaDto })
  @ApiNotFoundResponse()
  cancelar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<CancelamentoDeReservaDto> {
    return this.reservas.cancelar(id, { tipo: 'aluno', alunoId: sessao.sujeitoId });
  }
}

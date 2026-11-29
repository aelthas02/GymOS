import {
  Body,
  Controller,
  Get,
  HttpCode,
  type MessageEvent,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Sse,
  UseFilters,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiExtraModels,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { finalize, interval, map, merge, Observable, Subject } from 'rxjs';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import { RequirePermission, SessaoAtual } from '../../../autenticacao/interface/http/decoradores';
import { TEXTO_DO_MOTIVO } from '../../../integracoes/domain/mensagens';
import { SemTransacao } from '../../../platform/interface/http/sem-transacao';
import { MensagensAoVivo } from '../../application/ao-vivo';
import { AtendimentoDaRecepcao } from '../../application/atendimento';
import {
  CobrancaDeHojeDto,
  ConsultaDeConversasDto,
  DetalheDaConversaDto,
  EnvioDaRecepcaoDto,
  MensagemDaRecepcaoAoVivoDto,
  MensagemDaRecepcaoDto,
  PaginaDeConversasDto,
} from './dto';
import { ErrosDaRecepcaoFilter } from './erros.filter';

const PING_DO_SSE_MS = 25_000;
const uuid = new ParseUUIDPipe({ version: '4' });

/** Recepção (T18): "Cobranças de hoje" e "Falar com aluno". */
@ApiTags('recepcao')
@UseFilters(ErrosDaRecepcaoFilter)
@Controller('recepcao')
export class RecepcaoController {
  constructor(
    private readonly atendimento: AtendimentoDaRecepcao,
    private readonly aoVivo: MensagensAoVivo,
  ) {}

  @Get('cobrancas-de-hoje')
  @RequirePermission('recepcao:ver')
  @ApiOperation({
    operationId: 'listarCobrancasDeHoje',
    summary: 'Alunos em atraso (o mais antigo primeiro) e com vencimento em até 7 dias.',
  })
  @ApiOkResponse({ type: [CobrancaDeHojeDto] })
  cobrancasDeHoje(): Promise<CobrancaDeHojeDto[]> {
    return this.atendimento.cobrancasDeHoje();
  }

  @Get('conversas')
  @RequirePermission('recepcao:ver')
  @ApiOperation({
    operationId: 'listarConversasDaRecepcao',
    summary:
      'Conversas de "Falar com aluno", com os filtros e os contadores. Com busca, olha o cadastro inteiro.',
  })
  @ApiOkResponse({ type: PaginaDeConversasDto })
  @ApiBadRequestResponse({ description: 'Filtro ou cursor inválido.' })
  conversas(@Query() consulta: ConsultaDeConversasDto): Promise<PaginaDeConversasDto> {
    return this.atendimento.conversas({
      filtro: consulta.filtro ?? 'todos',
      busca: consulta.busca,
      limite: consulta.limite,
      cursor: consulta.cursor,
    });
  }

  @Get('conversas/:alunoId')
  @RequirePermission('recepcao:ver')
  @ApiOperation({
    operationId: 'obterConversaDaRecepcao',
    summary: 'A conversa com o aluno, o resumo financeiro e a parcela das ações rápidas.',
  })
  @ApiOkResponse({ type: DetalheDaConversaDto })
  @ApiNotFoundResponse({ description: 'Aluno não encontrado.' })
  async conversa(@Param('alunoId', uuid) alunoId: string): Promise<DetalheDaConversaDto> {
    const detalhe = await this.atendimento.conversa(alunoId);
    return {
      ...detalhe,
      mensagens: detalhe.mensagens.map((mensagem) => ({
        id: mensagem.id,
        direcao: mensagem.direcao,
        texto: mensagem.texto,
        estado: mensagem.estado,
        canal: mensagem.canal,
        criadaEm: mensagem.criadoEm.toISOString(),
      })),
    };
  }

  @Post('conversas/:alunoId/mensagens')
  @HttpCode(200)
  @RequirePermission('recepcao:criar')
  @ApiOperation({
    operationId: 'enviarMensagemDaRecepcao',
    summary:
      'Mensagem escrita pela Recepção (transacional). Sem canal, nada sai e a resposta traz o motivo.',
  })
  @ApiOkResponse({ type: EnvioDaRecepcaoDto })
  @ApiNotFoundResponse({ description: 'Aluno não encontrado.' })
  @ApiBadRequestResponse({ description: 'Mensagem vazia ou longa demais.' })
  async enviar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('alunoId', uuid) alunoId: string,
    @Body() corpo: MensagemDaRecepcaoDto,
  ): Promise<EnvioDaRecepcaoDto> {
    const resultado = await this.atendimento.enviarMensagem(
      { usuarioId: sessao.sujeitoId },
      alunoId,
      corpo.texto,
    );
    return {
      enviada: resultado.enviada,
      motivo: resultado.enviada ? null : TEXTO_DO_MOTIVO[resultado.motivo],
    };
  }

  @Sse('mensagens/ao-vivo/stream')
  @SemTransacao()
  @RequirePermission('recepcao:ver')
  @ApiProduces('text/event-stream')
  @ApiOperation({
    operationId: 'acompanharMensagensAoVivo',
    summary:
      'SSE do tenant: um evento por resposta de aluno (só os ids). Autentica com o Bearer (fetch com stream). Um `ping` a cada 25 s mantém a conexão.',
  })
  @ApiExtraModels(MensagemDaRecepcaoAoVivoDto)
  @ApiOkResponse({
    description: 'Fluxo text/event-stream; o `data` de cada evento é este objeto.',
    content: {
      'text/event-stream': { schema: { $ref: getSchemaPath(MensagemDaRecepcaoAoVivoDto) } },
    },
  })
  async stream(): Promise<Observable<MessageEvent>> {
    const mensagens = new Subject<MessageEvent>();
    const cancelar = await this.aoVivo.assinar((mensagem) => mensagens.next({ data: mensagem }));
    const pings = interval(PING_DO_SSE_MS).pipe(
      map((): MessageEvent => ({ type: 'ping', data: {} })),
    );
    return merge(mensagens, pings).pipe(finalize(() => void cancelar()));
  }
}

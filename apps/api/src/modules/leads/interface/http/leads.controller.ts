import {
  type ArgumentsHost,
  BadRequestException,
  Body,
  Catch,
  ConflictException,
  Controller,
  type ExceptionFilter,
  Get,
  HttpCode,
  type HttpException,
  NotFoundException,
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
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import { RequirePermission, SessaoAtual } from '../../../autenticacao/interface/http/decoradores';
import {
  ConflitoDoLeadError,
  LeadInvalidoError,
  LeadNaoEncontradoError,
} from '../../application/erros';
import { Leads } from '../../application/leads';
import {
  ConsultaDeLeadsDto,
  LeadDto,
  leadParaDto,
  NovoLeadDto,
  PaginaDeLeadsDto,
  RespostaAoLeadDto,
} from './dto';

function paraHttp(erro: Error): HttpException {
  if (erro instanceof LeadNaoEncontradoError) {
    return new NotFoundException(erro.message);
  }
  return erro instanceof ConflitoDoLeadError
    ? new ConflictException(erro.message)
    : new BadRequestException(erro.message);
}

@Catch(LeadInvalidoError, LeadNaoEncontradoError, ConflitoDoLeadError)
export class ErrosDosLeadsFilter implements ExceptionFilter {
  catch(erro: Error, host: ArgumentsHost): void {
    const http = paraHttp(erro);
    host.switchToHttp().getResponse<Response>().status(http.getStatus()).json(http.getResponse());
  }
}

/** Leads (T22): lista, formulário simples, resposta pelo WhatsApp e encerramento. */
@ApiTags('leads')
@UseFilters(ErrosDosLeadsFilter)
@Controller('leads')
export class LeadsController {
  constructor(private readonly leads: Leads) {}

  @Get()
  @RequirePermission('crm:ver')
  @ApiOperation({ operationId: 'listarLeads', summary: 'Leads, do mais novo ao mais antigo.' })
  @ApiOkResponse({ type: PaginaDeLeadsDto })
  async listar(@Query() consulta: ConsultaDeLeadsDto): Promise<PaginaDeLeadsDto> {
    const pagina = await this.leads.listar(
      { situacao: consulta.situacao, busca: consulta.busca },
      { limite: consulta.limite, cursor: consulta.cursor },
    );
    return { itens: pagina.itens.map(leadParaDto), proximoCursor: pagina.proximoCursor };
  }

  @Get(':id')
  @RequirePermission('crm:ver')
  @ApiOperation({ operationId: 'obterLead', summary: 'Um lead.' })
  @ApiOkResponse({ type: LeadDto })
  @ApiNotFoundResponse({ description: 'Lead não encontrado.' })
  async obter(@Param('id', ParseUUIDPipe) id: string): Promise<LeadDto> {
    return leadParaDto(await this.leads.obter(id));
  }

  @Post()
  @RequirePermission('crm:criar')
  @ApiOperation({ operationId: 'criarLead', summary: 'Cadastra um lead (formulário simples).' })
  @ApiCreatedResponse({ type: LeadDto })
  async criar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: NovoLeadDto,
  ): Promise<LeadDto> {
    return leadParaDto(await this.leads.criar({ usuarioId: sessao.sujeitoId }, corpo));
  }

  @Post(':id/resposta')
  @HttpCode(200)
  @RequirePermission('crm:editar')
  @ApiOperation({
    operationId: 'responderLead',
    summary:
      'Responde pelo WhatsApp (finalidade transacional) e marca como respondido. Sem texto, só marca.',
  })
  @ApiOkResponse({ type: LeadDto })
  @ApiConflictResponse({ description: 'Lead encerrado ou WhatsApp indisponível.' })
  async responder(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() corpo: RespostaAoLeadDto,
  ): Promise<LeadDto> {
    return leadParaDto(
      await this.leads.responder({ usuarioId: sessao.sujeitoId }, id, corpo.mensagem),
    );
  }

  @Post(':id/perda')
  @HttpCode(200)
  @RequirePermission('crm:editar')
  @ApiOperation({ operationId: 'perderLead', summary: 'Marca o lead como perdido.' })
  @ApiOkResponse({ type: LeadDto })
  @ApiConflictResponse({ description: 'Lead já encerrado.' })
  async perder(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LeadDto> {
    return leadParaDto(await this.leads.perder({ usuarioId: sessao.sujeitoId }, id));
  }
}

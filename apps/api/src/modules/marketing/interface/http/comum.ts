import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  type ExceptionFilter,
  type HttpException,
  NotFoundException,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { Response } from 'express';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import {
  ArquivoRecusadoError,
  ChaveDeOutroTenantError,
} from '../../../integracoes/domain/armazenamento';
import { LeadInvalidoError } from '../../../leads/application/erros';
import {
  DadosDoMarketingInvalidosError,
  NaoEncontradoNoMarketingError,
  OperacaoDoMarketingNaoPermitidaError,
} from '../../domain/erros';
import type { EnvioComContagem } from '../../application/envios';
import type { EnvioDto } from './dto';

export const executor = (sessao: ReivindicacoesDoAcesso) => ({ usuarioId: sessao.sujeitoId });
export const uuid = new ParseUUIDPipe({ version: '4' });

/** "Agendar": o instante pedido, quando veio. */
export const agendamento = (agendarPara?: string): { agendarPara?: Date } =>
  agendarPara ? { agendarPara: new Date(agendarPara) } : {};

export const envioDto = (envio: EnvioComContagem): EnvioDto => ({
  id: envio.id,
  nome: envio.nome,
  origem: envio.origem,
  texto: envio.texto,
  canal: envio.canal,
  situacao: envio.situacao,
  agendadoPara: envio.agendadoPara.toISOString(),
  concluidoEm: envio.concluidoEm?.toISOString() ?? null,
  semConsentimento: envio.semConsentimento,
  destinatarios: envio.destinatarios,
  criadoEm: envio.criadoEm.toISOString(),
});

function paraHttp(erro: Error): HttpException {
  // A chave de outra academia é como se não existisse.
  if (erro instanceof NaoEncontradoNoMarketingError || erro instanceof ChaveDeOutroTenantError) {
    return new NotFoundException(erro.message);
  }
  if (erro instanceof OperacaoDoMarketingNaoPermitidaError) {
    return new ConflictException(erro.message);
  }
  return new BadRequestException(erro.message);
}

/** Erros dos casos de uso do Marketing: 404, 409 ou 400. */
@Catch(
  NaoEncontradoNoMarketingError,
  OperacaoDoMarketingNaoPermitidaError,
  DadosDoMarketingInvalidosError,
  ArquivoRecusadoError,
  ChaveDeOutroTenantError,
  LeadInvalidoError,
)
export class ErrosDoMarketingFilter implements ExceptionFilter {
  catch(erro: Error, host: ArgumentsHost): void {
    const http = paraHttp(erro);
    host.switchToHttp().getResponse<Response>().status(http.getStatus()).json(http.getResponse());
  }
}

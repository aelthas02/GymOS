import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  type ExceptionFilter,
  type HttpException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Response } from 'express';
import { NaoEncontradoError, SemConsentimentoError } from '../../application/erros';
import { AvaliacaoInvalidaError } from '../../domain/avaliacao';
import { ConfiguracaoDaSaudeInvalidaError } from '../../domain/configuracao';
import { ConsultaRecusadaError } from '../../domain/consulta';
import { PacoteInvalidoError, SessaoRecusadaError } from '../../domain/personal';
import { PlanoAlimentarInvalidoError } from '../../domain/plano-alimentar';

function paraHttp(erro: Error): HttpException {
  if (erro instanceof NaoEncontradoError) {
    return new NotFoundException(erro.message);
  }
  if (erro instanceof ConsultaRecusadaError || erro instanceof SessaoRecusadaError) {
    return new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      message: erro.message,
      motivo: erro.motivo,
    });
  }
  if (erro instanceof SemConsentimentoError) {
    return new UnprocessableEntityException(erro.message);
  }
  return new BadRequestException(erro.message);
}

/** Erros dos casos de uso da Saúde: 404, 409 (agenda), 422 (sem autorização do aluno) ou 400. */
@Catch(
  NaoEncontradoError,
  SemConsentimentoError,
  AvaliacaoInvalidaError,
  ConfiguracaoDaSaudeInvalidaError,
  ConsultaRecusadaError,
  PlanoAlimentarInvalidoError,
  SessaoRecusadaError,
  PacoteInvalidoError,
)
export class ErrosDaSaudeFilter implements ExceptionFilter {
  catch(erro: Error, host: ArgumentsHost): void {
    const http = paraHttp(erro);
    host.switchToHttp().getResponse<Response>().status(http.getStatus()).json(http.getResponse());
  }
}

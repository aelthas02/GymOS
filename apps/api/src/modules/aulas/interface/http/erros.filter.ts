import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  type ExceptionFilter,
  type HttpException,
  NotFoundException,
} from '@nestjs/common';
import type { Response } from 'express';
import { ConflitoError, NaoEncontradoError, ReservaRecusadaError } from '../../application/erros';
import { AulaInvalidaError } from '../../domain/aula';

function paraHttp(erro: Error): HttpException {
  if (erro instanceof NaoEncontradoError) {
    return new NotFoundException(erro.message);
  }
  if (erro instanceof ReservaRecusadaError) {
    return new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      message: erro.message,
      motivo: erro.motivo,
    });
  }
  if (erro instanceof ConflitoError) {
    return new ConflictException(erro.message);
  }
  return new BadRequestException(erro.message);
}

/** Erros dos casos de uso das aulas: 404, 409 (com o motivo da recusa) ou 400. */
@Catch(NaoEncontradoError, ConflitoError, ReservaRecusadaError, AulaInvalidaError)
export class ErrosDasAulasFilter implements ExceptionFilter {
  catch(erro: Error, host: ArgumentsHost): void {
    const http = paraHttp(erro);
    host.switchToHttp().getResponse<Response>().status(http.getStatus()).json(http.getResponse());
  }
}

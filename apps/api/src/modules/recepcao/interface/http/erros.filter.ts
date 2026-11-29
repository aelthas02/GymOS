import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  type ExceptionFilter,
  type HttpException,
  NotFoundException,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  AlunoDaRecepcaoNaoEncontradoError,
  AtendimentoInvalidoError,
} from '../../application/erros';

/** Erros da Recepção: 404 (aluno) ou 400 (pedido inválido) com a mensagem do caso de uso. */
@Catch(AlunoDaRecepcaoNaoEncontradoError, AtendimentoInvalidoError)
export class ErrosDaRecepcaoFilter implements ExceptionFilter {
  catch(erro: Error, host: ArgumentsHost): void {
    const http: HttpException =
      erro instanceof AlunoDaRecepcaoNaoEncontradoError
        ? new NotFoundException(erro.message)
        : new BadRequestException(erro.message);
    host.switchToHttp().getResponse<Response>().status(http.getStatus()).json(http.getResponse());
  }
}

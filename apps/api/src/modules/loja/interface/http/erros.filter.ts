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
import { NaoEncontradoError as NaoEncontradoNaCobrancaError } from '../../../cobranca/application/erros';
import { OperacaoDePagamentoInvalidaError } from '../../../cobranca/domain/pagamento';
import {
  CategoriaComProdutosError,
  CompraRecusadaError,
  ConflitoError,
  NaoEncontradoError,
} from '../../application/erros';
import { DadosDaLojaInvalidosError } from '../../domain/catalogo';

const conflito = (message: string, extra: Record<string, unknown>): HttpException =>
  new ConflictException({ statusCode: 409, error: 'Conflict', message, ...extra });

function paraHttp(erro: Error): HttpException {
  if (erro instanceof NaoEncontradoError || erro instanceof NaoEncontradoNaCobrancaError) {
    return new NotFoundException(erro.message);
  }
  if (erro instanceof CompraRecusadaError) {
    return conflito(erro.message, { motivo: erro.motivo });
  }
  if (erro instanceof CategoriaComProdutosError) {
    return conflito(erro.message, { produtos: erro.produtos });
  }
  if (erro instanceof ConflitoError || erro instanceof OperacaoDePagamentoInvalidaError) {
    return new ConflictException(erro.message);
  }
  return new BadRequestException(erro.message);
}

/** Erros dos casos de uso da Loja: 404, 409 (com o motivo ou os produtos) ou 400. */
@Catch(
  NaoEncontradoError,
  NaoEncontradoNaCobrancaError,
  CompraRecusadaError,
  CategoriaComProdutosError,
  ConflitoError,
  OperacaoDePagamentoInvalidaError,
  DadosDaLojaInvalidosError,
)
export class ErrosDaLojaFilter implements ExceptionFilter {
  catch(erro: Error, host: ArgumentsHost): void {
    const http = paraHttp(erro);
    host.switchToHttp().getResponse<Response>().status(http.getStatus()).json(http.getResponse());
  }
}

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
import { NaoEncontradoError as NaoEncontradoNaCobrancaError } from '../../../cobranca/application/erros';
import { CartaoRecusadoError } from '../../../cobranca/domain/cartao';
import { OperacaoDePagamentoInvalidaError } from '../../../cobranca/domain/pagamento';
import { NaoEncontradoError, SemConsentimentoError } from '../../application/erros';
import { AvaliacaoInvalidaError } from '../../domain/avaliacao';
import { ConfiguracaoDaSaudeInvalidaError } from '../../domain/configuracao';
import { ConsultaRecusadaError } from '../../domain/consulta';
import { PacoteInvalidoError, SessaoRecusadaError } from '../../domain/personal';
import { PlanoAlimentarInvalidoError } from '../../domain/plano-alimentar';

function paraHttp(erro: Error): HttpException {
  if (erro instanceof NaoEncontradoError || erro instanceof NaoEncontradoNaCobrancaError) {
    return new NotFoundException(erro.message);
  }
  // Pagar o pacote no cartão (E5): a recusa e a operação inválida chegam ao app como 409.
  if (erro instanceof CartaoRecusadoError || erro instanceof OperacaoDePagamentoInvalidaError) {
    return new ConflictException(erro.message);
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
  NaoEncontradoNaCobrancaError,
  CartaoRecusadoError,
  OperacaoDePagamentoInvalidaError,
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

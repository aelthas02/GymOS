import { MENSAGEM_DA_RECUSA, type RecusaDaReserva } from '../domain/reserva';

// Erros dos casos de uso das aulas; o controller os traduz em 404 e 409.

export class NaoEncontradoError extends Error {
  constructor(recurso: string) {
    super(`${recurso} não encontrado(a).`);
    this.name = 'NaoEncontradoError';
  }
}

export class ConflitoError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'ConflitoError';
  }
}

export class ReservaRecusadaError extends ConflitoError {
  constructor(
    readonly motivo: RecusaDaReserva,
    complemento = '',
  ) {
    super(`${MENSAGEM_DA_RECUSA[motivo]}${complemento}`);
    this.name = 'ReservaRecusadaError';
  }
}

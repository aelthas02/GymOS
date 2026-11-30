export class LeadInvalidoError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'LeadInvalidoError';
  }
}

export class LeadNaoEncontradoError extends Error {
  constructor() {
    super('Lead não encontrado.');
    this.name = 'LeadNaoEncontradoError';
  }
}

/** Lead já convertido ou perdido, ou o WhatsApp não pôde enviar. */
export class ConflitoDoLeadError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'ConflitoDoLeadError';
  }
}

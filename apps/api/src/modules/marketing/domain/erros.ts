/** Dado que as regras do Marketing não aceitam (400). */
export class DadosDoMarketingInvalidosError extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'DadosDoMarketingInvalidosError';
  }
}

/** A situação atual não permite a operação (409). */
export class OperacaoDoMarketingNaoPermitidaError extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'OperacaoDoMarketingNaoPermitidaError';
  }
}

export class NaoEncontradoNoMarketingError extends Error {
  constructor(o: string, genero: 'o' | 'a' = 'o') {
    super(`${o} não encontrad${genero}.`);
    this.name = 'NaoEncontradoNoMarketingError';
  }
}

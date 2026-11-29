export class AtendimentoInvalidoError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'AtendimentoInvalidoError';
  }
}

export class AlunoDaRecepcaoNaoEncontradoError extends Error {
  constructor() {
    super('Aluno não encontrado.');
    this.name = 'AlunoDaRecepcaoNaoEncontradoError';
  }
}

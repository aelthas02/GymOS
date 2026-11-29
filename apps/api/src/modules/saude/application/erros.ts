export class NaoEncontradoError extends Error {
  constructor(o: string) {
    super(`${o} não encontrado.`);
    this.name = 'NaoEncontradoError';
  }
}

/** Sem o consentimento `dados_de_saude` nada é gravado nem mostrado. */
export class SemConsentimentoError extends Error {
  constructor(
    mensagem = 'Sem a autorização do aluno para dados de saúde, a avaliação não pode ser salva.',
  ) {
    super(mensagem);
    this.name = 'SemConsentimentoError';
  }
}

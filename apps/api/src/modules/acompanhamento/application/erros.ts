// Erros dos casos de uso do acompanhamento; o controller os traduz em 404, 409 e 422.

export class NaoEncontradoError extends Error {
  constructor(recurso: string) {
    super(`${recurso} não encontrado.`);
    this.name = 'NaoEncontradoError';
  }
}

/** Dado de saúde (avaliação física, meta de composição corporal) sem `saude:avaliacoes:ver`. */
export class SemPermissaoDeSaudeError extends Error {
  constructor(
    motivo = 'Metas de composição corporal (gordura, peso e massa magra) exigem a permissão de ver avaliações físicas.',
  ) {
    super(motivo);
    this.name = 'SemPermissaoDeSaudeError';
  }
}

/** Meta da avaliação física sem o consentimento de dados de saúde do aluno. */
export class SemConsentimentoError extends Error {
  constructor(
    motivo = 'O aluno não autorizou o uso de dados de saúde: a meta da avaliação física não pode ser usada.',
  ) {
    super(motivo);
    this.name = 'SemConsentimentoError';
  }
}

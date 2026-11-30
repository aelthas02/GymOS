export class RelatorioInvalidoError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'RelatorioInvalidoError';
  }
}

/** Não existe, é de outro usuário, ou o módulo dele está desligado. */
export class RelatorioNaoEncontradoError extends Error {
  constructor(mensagem = 'Relatório não encontrado.') {
    super(mensagem);
    this.name = 'RelatorioNaoEncontradoError';
  }
}

/** Falta a permissão do dono do dado. */
export class RelatorioSemPermissaoError extends Error {
  constructor() {
    super('Seu acesso não inclui os dados deste relatório.');
    this.name = 'RelatorioSemPermissaoError';
  }
}

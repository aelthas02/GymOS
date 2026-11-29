import { HttpErrorResponse } from '@angular/common/http';

const MENSAGEM_PADRAO = 'Não foi possível concluir agora. Tente de novo em instantes.';

/** Mensagem da API (`message` do Nest) ou o texto padrão da ação. */
export function mensagemDaApi(erro: unknown, padrao: string = MENSAGEM_PADRAO): string {
  if (!(erro instanceof HttpErrorResponse)) {
    return padrao;
  }
  const mensagem: unknown = (erro.error as { message?: unknown } | null)?.message;
  if (typeof mensagem === 'string' && mensagem !== '') {
    return mensagem;
  }
  if (Array.isArray(mensagem) && mensagem.length > 0) {
    return mensagem.join(' ');
  }
  return padrao;
}

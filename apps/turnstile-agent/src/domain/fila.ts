import type { ItemDaFila } from './modelos';

// Regras da fila offline: como montar o lote, quando um envio vale como entregue e o que fazer com
// uma falha. A fila só perde um acesso depois de a API confirmar; reenviar é seguro (idDeOrigem).

/** A API aceita 500, mas o corpo JSON dela vai até 100 kB: 100 acessos cabem com folga. */
export const TAMANHO_DO_LOTE = 100;

/**
 * O próximo lote, a partir do acesso mais antigo. A unidade vale para o lote inteiro na API, então o
 * lote só junta acessos da mesma unidade.
 */
export function montarLote(
  pendentes: readonly ItemDaFila[],
  maximo: number = TAMANHO_DO_LOTE,
): ItemDaFila[] {
  const primeiro = pendentes[0];
  if (!primeiro) {
    return [];
  }
  return pendentes.filter((item) => item.unidadeId === primeiro.unidadeId).slice(0, maximo);
}

export interface RespostaDoEnvio {
  gravados: number;
  repetidos: number;
}

/**
 * Só vale como entregue se a API deu conta de todos os registros do lote. Uma resposta qualquer com
 * status 200 (portal de login do Wi-Fi, proxy) não pode apagar a fila.
 */
export const envioConfirmado = (resposta: RespostaDoEnvio, enviados: number): boolean =>
  resposta.gravados >= 0 &&
  resposta.repetidos >= 0 &&
  resposta.gravados + resposta.repetidos === enviados;

export type FalhaDeEnvio = 'tentar_depois' | 'credencial_recusada' | 'conteudo_recusado';

/**
 * `status` nulo é falha de rede, tempo esgotado ou resposta ilegível. Só 400, 413 e 422 culpam o
 * conteúdo do lote; o resto (5xx, 404 de endereço errado, 429) é tentado de novo sem mexer na fila.
 */
export function classificarFalha(status: number | null): FalhaDeEnvio {
  if (status === 401) {
    return 'credencial_recusada';
  }
  return status === 400 || status === 413 || status === 422 ? 'conteudo_recusado' : 'tentar_depois';
}

/** Lote recusado é dividido ao meio até isolar o acesso ruim, para ele não travar os demais. */
export const dividirLote = (tamanho: number): number => Math.max(1, Math.floor(tamanho / 2));

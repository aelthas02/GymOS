// O QR offline depende do relógio do computador da recepção. A cada batimento o agente compara a hora
// dele com a do servidor e guarda a diferença, que continua valendo sem internet. Sem isso, um PC
// adiantado ou atrasado recusaria QR válidos, e a API recusaria acessos "no futuro".

/** Com ida e volta mais demorada que isto, a estimativa é imprecisa demais. */
const IDA_E_VOLTA_MAXIMA_MS = 10_000;
/** Diferenças menores que esta são ruído da rede. */
const DESVIO_IRRELEVANTE_MS = 2_000;

/**
 * Quanto somar ao relógio local para chegar ao do servidor, ou `null` se esta medida não serve.
 * `enviadoEm` e `respondidoEm` são do relógio local.
 */
export function estimarDesvio(
  recebidoNoServidor: Date,
  enviadoEm: Date,
  respondidoEm: Date,
): number | null {
  const idaEVolta = respondidoEm.getTime() - enviadoEm.getTime();
  if (Number.isNaN(recebidoNoServidor.getTime()) || idaEVolta < 0) {
    return null;
  }
  if (idaEVolta > IDA_E_VOLTA_MAXIMA_MS) {
    return null;
  }
  const desvio = Math.round(recebidoNoServidor.getTime() - (enviadoEm.getTime() + idaEVolta / 2));
  return Math.abs(desvio) < DESVIO_IRRELEVANTE_MS ? 0 : desvio;
}

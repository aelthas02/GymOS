/** Um arquivo publicado, entregue em fluxo (dezenas de MB). */
export interface ArquivoDoAgente {
  fluxo: NodeJS.ReadableStream;
  tamanho: number;
}

export interface PacoteAssinadoPublicado {
  manifesto: string;
  assinatura: string;
}

/**
 * O que o CI publicou do agente da catraca (T24b). A assinatura é conferida pelo agente, com a chave
 * embutida nele: a API não tem chave nenhuma e não precisa ser confiável para isso.
 */
export abstract class PacotesDoAgente {
  /** `null` sem instalador publicado. */
  abstract versaoDoInstalador(): Promise<string | null>;
  abstract instalador(): Promise<ArquivoDoAgente | null>;
  abstract atualizacao(): Promise<PacoteAssinadoPublicado | null>;
  abstract executavel(): Promise<ArquivoDoAgente | null>;
}

import {
  type ContaDaRede,
  type MetricasDaRede,
  type PedidoDePublicacaoNaRede,
  RedesSociais,
} from '../application/portas';
import type { CanalDePublicacao, FormatoDePublicacao } from '../domain/publicacao';

// Graph API da Meta (ADR-011), atrás de `REDES_SOCIAIS_PROVEDOR=meta`. Não foi exercitada contra a
// Meta: precisa de contas reais (o `ProvedorMeta` ainda só tem o fake). O token vai no cabeçalho,
// nunca na URL, para não aparecer em log de proxy.

export class FalhaNaGraphApiError extends Error {
  constructor(
    readonly status: number,
    detalhe: string,
  ) {
    super(`A Graph API respondeu ${status}: ${detalhe}`);
    this.name = 'FalhaNaGraphApiError';
  }
}

export class CanalSemApiDePublicacaoError extends Error {
  constructor() {
    super('A API oficial do WhatsApp não publica no status.');
    this.name = 'CanalSemApiDePublicacaoError';
  }
}

const TEMPO_LIMITE_MS = 10_000;

interface RespostaDeMetricas {
  data?: { name: string; values?: { value?: number }[] }[];
}

export class RedesSociaisMeta extends RedesSociais {
  constructor(
    /** Com a versão: `https://graph.facebook.com/v23.0`. */
    private readonly base: string,
    private readonly requisitar: typeof fetch = fetch,
  ) {
    super();
  }

  async publicar(pedido: PedidoDePublicacaoNaRede): Promise<{ idExterno: string }> {
    switch (pedido.canal) {
      case 'instagram':
        return this.noInstagram(pedido);
      case 'facebook':
        return this.noFacebook(pedido);
      case 'whatsapp':
        throw new CanalSemApiDePublicacaoError();
    }
  }

  async metricas(pedido: {
    canal: CanalDePublicacao;
    formato: FormatoDePublicacao;
    conta: ContaDaRede;
    idExterno: string;
  }): Promise<MetricasDaRede> {
    // O Instagram não informa cliques por mídia.
    const metricas = pedido.canal === 'facebook' ? 'post_impressions_unique,post_clicks' : 'reach';
    const resposta = await this.chamar<RespostaDeMetricas>(
      'GET',
      `${encodeURIComponent(pedido.idExterno)}/insights?metric=${metricas}`,
      pedido.conta.token,
    );
    const valor = (nome: string): number =>
      resposta.data?.find((item) => item.name === nome)?.values?.[0]?.value ?? 0;
    return pedido.canal === 'facebook'
      ? { alcance: valor('post_impressions_unique'), cliques: valor('post_clicks') }
      : { alcance: valor('reach'), cliques: 0 };
  }

  /** Publicação de conteúdo: cria o contêiner da mídia e depois o publica. */
  private async noInstagram(pedido: PedidoDePublicacaoNaRede): Promise<{ idExterno: string }> {
    const conta = encodeURIComponent(pedido.conta.contaId);
    const container = await this.chamar<{ id: string }>(
      'POST',
      `${conta}/media`,
      pedido.conta.token,
      {
        image_url: pedido.imagemUrl,
        ...(pedido.formato === 'stories' ? { media_type: 'STORIES' } : { caption: pedido.legenda }),
      },
    );
    const midia = await this.chamar<{ id: string }>(
      'POST',
      `${conta}/media_publish`,
      pedido.conta.token,
      { creation_id: container.id },
    );
    return { idExterno: midia.id };
  }

  private async noFacebook(pedido: PedidoDePublicacaoNaRede): Promise<{ idExterno: string }> {
    const foto = await this.chamar<{ id: string; post_id?: string }>(
      'POST',
      `${encodeURIComponent(pedido.conta.contaId)}/photos`,
      pedido.conta.token,
      { url: pedido.imagemUrl, caption: pedido.legenda },
    );
    return { idExterno: foto.post_id ?? foto.id };
  }

  private async chamar<T>(
    metodo: 'GET' | 'POST',
    caminho: string,
    token: string,
    corpo?: Record<string, string>,
  ): Promise<T> {
    const resposta = await this.requisitar(`${this.base}/${caminho}`, {
      method: metodo,
      headers: {
        authorization: `Bearer ${token}`,
        ...(corpo ? { 'content-type': 'application/json' } : {}),
      },
      ...(corpo ? { body: JSON.stringify(corpo) } : {}),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
    if (!resposta.ok) {
      const erro = (await resposta.json().catch(() => ({}))) as { error?: { message?: string } };
      throw new FalhaNaGraphApiError(resposta.status, erro.error?.message ?? 'sem detalhe');
    }
    return (await resposta.json()) as T;
  }
}

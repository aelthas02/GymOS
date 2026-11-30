import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  type MetricasDaRede,
  type PedidoDePublicacaoNaRede,
  RedesSociais,
} from '../application/portas';
import type { CanalDePublicacao } from '../domain/publicacao';

const resumo = (texto: string): string => createHash('sha256').update(texto).digest('hex');

/** Redes sociais de mentira (T31a): sem rede, ids e métricas determinísticos. */
@Injectable()
export class RedesSociaisFake extends RedesSociais {
  /** O que foi publicado, para os testes. */
  readonly publicadas: (PedidoDePublicacaoNaRede & { idExterno: string })[] = [];
  private readonly comFalha = new Set<CanalDePublicacao>();

  /** As próximas publicações no canal são recusadas, até `restaurar`. */
  falhar(canal: CanalDePublicacao): void {
    this.comFalha.add(canal);
  }

  restaurar(): void {
    this.comFalha.clear();
  }

  async publicar(pedido: PedidoDePublicacaoNaRede): Promise<{ idExterno: string }> {
    if (this.comFalha.has(pedido.canal)) {
      throw new Error(`A rede fake recusou a publicação no canal ${pedido.canal}.`);
    }
    const idExterno = `fake_${pedido.canal}_${pedido.formato}_${resumo(
      `${pedido.conta.contaId}|${pedido.imagemUrl}|${pedido.legenda}`,
    ).slice(0, 16)}`;
    this.publicadas.push({ ...pedido, idExterno });
    return { idExterno };
  }

  /** Alcance de 300 a 10.299 e cliques de até 5% dele, sempre os mesmos para o mesmo id. */
  async metricas({ idExterno }: { idExterno: string }): Promise<MetricasDaRede> {
    const semente = Number.parseInt(resumo(idExterno).slice(0, 8), 16);
    const alcance = 300 + (semente % 10_000);
    return { alcance, cliques: Math.floor(alcance / (20 + (semente % 30))) };
  }
}

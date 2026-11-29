import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type {
  CaixaDePareamento,
  PedidoAoServico,
  RespostaDoServico,
} from '../application/pedido-de-pareamento';
import { gravarInteiro } from './atualizacao-em-disco';

export class CaixaDePareamentoEmDisco implements CaixaDePareamento {
  private readonly pedido: string;
  private readonly retorno: string;

  constructor(private readonly pasta: string) {
    this.pedido = join(pasta, 'pareamento-pedido.json');
    this.retorno = join(pasta, 'pareamento-resposta.json');
  }

  pedir(pedido: PedidoAoServico): void {
    mkdirSync(this.pasta, { recursive: true });
    rmSync(this.retorno, { force: true });
    gravarInteiro(this.pedido, JSON.stringify(pedido));
  }

  retirarPedido(): PedidoAoServico | null {
    if (!this.temPedido()) {
      return null;
    }
    try {
      return JSON.parse(readFileSync(this.pedido, 'utf8')) as PedidoAoServico;
    } catch {
      return null;
    } finally {
      rmSync(this.pedido, { force: true });
    }
  }

  temPedido(): boolean {
    return existsSync(this.pedido);
  }

  responder(resposta: RespostaDoServico): void {
    gravarInteiro(this.retorno, JSON.stringify(resposta));
  }

  resposta(id: string): RespostaDoServico | null {
    try {
      const lida = JSON.parse(readFileSync(this.retorno, 'utf8')) as RespostaDoServico;
      return lida.id === id ? lida : null;
    } catch {
      return null;
    }
  }

  desistir(): void {
    rmSync(this.pedido, { force: true });
  }
}

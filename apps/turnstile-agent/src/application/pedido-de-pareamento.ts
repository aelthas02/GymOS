// O serviço roda numa conta própria e a credencial é cifrada por conta (DPAPI): quem pareia precisa ser
// ele. O instalador só deixa o pedido na pasta de dados, que só o administrador e o serviço acessam.

export interface PedidoAoServico {
  id: string;
  codigo: string;
  nome: string;
  apiUrl: string;
  tenant: string | null;
}

export interface RespostaDoServico {
  id: string;
  ok: boolean;
  mensagem: string;
}

export interface CaixaDePareamento {
  pedir(pedido: PedidoAoServico): void;
  /** Lê e apaga: o código só vale uma vez. */
  retirarPedido(): PedidoAoServico | null;
  temPedido(): boolean;
  responder(resposta: RespostaDoServico): void;
  resposta(id: string): RespostaDoServico | null;
  desistir(): void;
}

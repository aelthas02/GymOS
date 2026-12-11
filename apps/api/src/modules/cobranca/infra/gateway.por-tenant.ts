import {
  type CartaoTokenizado,
  type CobrancaNoCartao,
  type CobrancaNoProvedor,
  type DadosDoCartao,
  type EventoDoProvedor,
  GatewayDePagamento,
  type PedidoDeCobranca,
  type ResultadoNoCartao,
  type SituacaoDaCobranca,
} from '../application/portas';

/**
 * O provedor de pagamento escolhido a cada chamada: na academia demo é sempre o fake que aprova
 * tudo (D3, E5), para nada sair do sistema nem com o provedor real ligado.
 */
export class GatewayDePagamentoPorTenant extends GatewayDePagamento {
  constructor(private readonly escolher: () => GatewayDePagamento) {
    super();
  }

  get provedor(): string {
    return this.escolher().provedor;
  }

  criarCobranca(pedido: PedidoDeCobranca): Promise<CobrancaNoProvedor> {
    return this.escolher().criarCobranca(pedido);
  }

  tokenizarCartao(dados: DadosDoCartao): Promise<CartaoTokenizado> {
    return this.escolher().tokenizarCartao(dados);
  }

  cobrarNoCartao(pedido: CobrancaNoCartao): Promise<ResultadoNoCartao> {
    return this.escolher().cobrarNoCartao(pedido);
  }

  consultar(idExterno: string): Promise<SituacaoDaCobranca> {
    return this.escolher().consultar(idExterno);
  }

  cancelar(idExterno: string): Promise<void> {
    return this.escolher().cancelar(idExterno);
  }

  estornar(idExterno: string, valorCentavos: number): Promise<{ idEstorno: string }> {
    return this.escolher().estornar(idExterno, valorCentavos);
  }

  assinaturaValida(corpo: unknown, cabecalhos: Record<string, string | undefined>): boolean {
    return this.escolher().assinaturaValida(corpo, cabecalhos);
  }

  interpretar(corpo: unknown): EventoDoProvedor | null {
    return this.escolher().interpretar(corpo);
  }
}

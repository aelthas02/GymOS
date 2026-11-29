import { Injectable } from '@nestjs/common';
import { centavos, formatarBrl } from '@gymos/shared-money';
import { Notificador } from '../../avisos/application/notificador';
import { cruzouOMinimo, type Produto } from '../domain/catalogo';
import type { ConfiguracaoDaLoja } from '../domain/configuracao';
import { type MotivoDoCancelamento, type Pedido, TEXTO_DO_CANCELAMENTO } from '../domain/pedido';
import { EquipeDaLoja } from './portas';

const LINK_DO_APP = '/loja';
const LINK_DO_PAINEL = '/modulos/loja/pedidos';

/** Os avisos da Loja, sempre pelo `Notificador` (T13e), dentro da transação do caso de uso. */
@Injectable()
export class AvisosDaLoja {
  constructor(
    private readonly notificador: Notificador,
    private readonly equipe: EquipeDaLoja,
  ) {}

  async pedidoPronto(pedido: Pedido): Promise<void> {
    const entrega = pedido.entrega === 'entrega';
    await this.aoAluno(
      pedido,
      entrega ? 'Pedido confirmado' : 'Pedido pronto para retirada',
      entrega
        ? `O pedido #${pedido.numero} vai ser entregue na academia.`
        : `O pedido #${pedido.numero} está na recepção.`,
    );
  }

  async pedidoCancelado(
    pedido: Pedido,
    motivo: MotivoDoCancelamento,
    estornadoCentavos: number,
  ): Promise<void> {
    const estorno =
      estornadoCentavos > 0 ? ` ${formatarBrl(centavos(estornadoCentavos))} serão estornados.` : '';
    await this.aoAluno(
      pedido,
      'Pedido cancelado',
      `Pedido #${pedido.numero}: ${TEXTO_DO_CANCELAMENTO[motivo]}${estorno}`,
    );
  }

  /**
   * Chamado a cada saída de estoque com o antes e o depois: avisa a gerência e a recepção quando o
   * produto cruza o mínimo, se a loja e o produto pedem o aviso.
   */
  async estoqueMudou(
    produto: Produto,
    antes: number,
    depois: number,
    config: ConfiguracaoDaLoja,
  ): Promise<void> {
    if (
      !config.avisarEstoqueBaixo ||
      !produto.avisarEstoqueBaixo ||
      !produto.ativo ||
      !cruzouOMinimo(antes, depois, produto.estoqueMinimo)
    ) {
      return;
    }
    const texto = `${produto.nome}: ${Math.max(0, depois)} ${depois === 1 ? 'unidade' : 'unidades'} (mínimo ${produto.estoqueMinimo}).`;
    for (const usuarioId of await this.equipe.usuariosDoAvisoDeEstoque()) {
      await this.notificador.notificar({
        destinatario: { tipo: 'funcionario', id: usuarioId },
        tipo: 'loja',
        titulo: 'Estoque baixo',
        texto: texto.slice(0, 500),
        link: LINK_DO_PAINEL,
        push: true,
      });
    }
  }

  private async aoAluno(pedido: Pedido, titulo: string, texto: string): Promise<void> {
    if (!pedido.alunoId) {
      return;
    }
    await this.notificador.notificar({
      destinatario: { tipo: 'aluno', id: pedido.alunoId },
      tipo: 'loja',
      titulo,
      texto: texto.slice(0, 500),
      link: LINK_DO_APP,
      push: true,
    });
  }
}

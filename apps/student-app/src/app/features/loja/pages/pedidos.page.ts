import { ChangeDetectionStrategy, Component, inject, type OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { EmptyState } from '@gymos/ui';
import { Tela } from '../../../core/componentes/tela';
import { reais } from '../../../core/dinheiro';
import { criarRecurso } from '../../../core/recurso';
import { situacaoDoPedido } from '../data-access/pedidos';

@Component({
  selector: 'app-pedidos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, EmptyState, Tela],
  styles: `
    a.cartao {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
      color: var(--ink);
      text-decoration: none;
    }
    a.cartao .linha {
      align-self: stretch;
    }
  `,
  template: `
    <app-tela
      titulo="Meus pedidos"
      voltar="/loja"
      sobretitulo="Loja"
      [estado]="pedidos.estado()"
      (tentar)="pedidos.carregar()"
    >
      @for (pedido of pedidos.dados(); track pedido.id) {
        @let situacao = situacaoDoPedido(pedido);
        <a class="cartao" [routerLink]="['/loja/pedidos', pedido.id]">
          <div class="linha">
            <b>Pedido #{{ pedido.numero }}</b>
            <b>{{ reais(pedido.totalCentavos) }}</b>
          </div>
          <span class="selo">{{ situacao.texto }}</span>
          <div class="apagado">{{ situacao.detalhe }}</div>
        </a>
      } @empty {
        <section class="cartao">
          <ui-empty-state heading="Nenhum pedido" description="Seus pedidos aparecem aqui." />
        </section>
      }
      <a class="botao" routerLink="/loja">Voltar para a loja</a>
    </app-tela>
  `,
})
export class PedidosPage implements OnInit {
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly pedidos = criarRecurso(() => this.api.get('/api/app/loja/pedidos'));
  protected readonly reais = reais;
  protected readonly situacaoDoPedido = situacaoDoPedido;

  ngOnInit(): void {
    void this.pedidos.carregar();
  }
}

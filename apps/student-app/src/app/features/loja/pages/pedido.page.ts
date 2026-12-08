import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { Tela } from '../../../core/componentes/tela';
import { reais } from '../../../core/dinheiro';
import { desenharQr } from '../../../core/qr';
import { criarRecurso } from '../../../core/recurso';
import { situacaoDoPedido } from '../data-access/pedidos';

const CONSULTA_DO_PAGAMENTO_EM_MS = 4000;

/** Um pedido; com o PIX em aberto, consulta a API até a confirmação chegar. */
@Component({
  selector: 'app-pedido-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Tela],
  styles: `
    .pix {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      text-align: center;
    }
    svg {
      width: min(70vw, 240px);
      height: auto;
      fill: var(--ink);
    }
    textarea {
      resize: none;
    }
    li {
      padding: 12px 0;
    }
    li:first-child {
      border-top: 0;
    }
  `,
  template: `
    <app-tela
      [titulo]="recurso.dados() ? 'Pedido #' + recurso.dados()?.numero : 'Pedido'"
      voltar="/loja"
      sobretitulo="Loja"
      [estado]="recurso.estado()"
      (tentar)="recurso.carregar()"
    >
      @if (recurso.dados(); as pedido) {
        @let situacao = situacaoDoPedido(pedido);
        <section class="cartao" role="status">
          <div class="destaque">{{ situacao.texto }}</div>
          <div class="apagado">{{ situacao.detalhe }}</div>
        </section>

        @if (pedido.situacao === 'pagamento_pendente' && pedido.pix; as pix) {
          <section class="cartao pix" aria-label="Pagamento por PIX">
            @if (qr(); as desenho) {
              <svg
                role="img"
                aria-label="QR Code do PIX"
                shape-rendering="crispEdges"
                [attr.viewBox]="'-2 -2 ' + (desenho.lado + 4) + ' ' + (desenho.lado + 4)"
              >
                <path [attr.d]="desenho.caminho" />
              </svg>
            }
            <label for="pix">PIX copia e cola</label>
            <textarea id="pix" class="campo" rows="4" readonly [value]="pix.copiaECola"></textarea>
            <button
              type="button"
              class="botao botao--acento botao--largo botao--grande"
              (click)="copiar(pix.copiaECola)"
            >
              {{ copiado() ? 'Copiado' : 'Copiar código' }}
            </button>
            <p class="recado apagado">
              Aguardando a confirmação. O código vale até {{ hora(pix.expiraEm) }}.
            </p>
          </section>
        }

        <section class="cartao" aria-label="Itens do pedido">
          <ul class="itens">
            @for (item of pedido.itens; track item.produtoId) {
              <li class="linha">
                <span>{{ item.quantidade }}x {{ item.nome }}</span>
                <span>{{ reais(item.totalCentavos) }}</span>
              </li>
            }
            <li class="linha">
              <b>Total</b>
              <b>{{ reais(pedido.totalCentavos) }}</b>
            </li>
          </ul>
        </section>
      }
      <a class="botao" routerLink="/loja/pedidos">Meus pedidos</a>
    </app-tela>
  `,
})
export class PedidoPage implements OnInit {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly recurso = criarRecurso(() =>
    this.api.get('/api/app/loja/pedidos/{id}', { caminho: { id: this.id } }),
  );
  protected readonly copiado = signal(false);
  protected readonly reais = reais;
  protected readonly situacaoDoPedido = situacaoDoPedido;

  private readonly copiaECola = computed(() => this.recurso.dados()?.pix?.copiaECola ?? null);
  protected readonly qr = computed(() => {
    const texto = this.copiaECola();
    return texto ? desenharQr(texto) : null;
  });

  private proxima: ReturnType<typeof setTimeout> | undefined;
  private destruido = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      clearTimeout(this.proxima);
    });
  }

  ngOnInit(): void {
    void this.acompanhar();
  }

  protected hora(instante: string): string {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(instante));
  }

  protected async copiar(texto: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set(true);
    } catch {
      // Sem acesso à área de transferência: o texto continua na tela para copiar à mão.
    }
  }

  private async acompanhar(): Promise<void> {
    await this.recurso.carregar();
    if (!this.destruido && this.recurso.dados()?.situacao === 'pagamento_pendente') {
      this.proxima = setTimeout(() => void this.acompanhar(), CONSULTA_DO_PAGAMENTO_EM_MS);
    }
  }
}

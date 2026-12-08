import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { type ConfiguracaoDeTutorial, EmptyState, Icon } from '@gymos/ui';
import { Tela } from '../../../core/componentes/tela';
import { reais } from '../../../core/dinheiro';
import { criarRecurso } from '../../../core/recurso';
import { CarrinhoStore } from '../data-access/carrinho.store';

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'categorias', numero: 1, texto: 'Filtre pela categoria' },
    { alvo: 'produtos', numero: 2, texto: 'Toque em + para comprar' },
    { alvo: 'carrinho', numero: 3, texto: 'Pague e retire na recepção' },
  ],
};

@Component({
  selector: 'app-loja-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, EmptyState, Icon, Tela],
  styles: `
    .grade {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .produto {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 8px;
      min-width: 0;
      padding: 8px;
    }
    .foto {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 112px;
      border-radius: var(--radius-control);
      background: var(--accent-soft);
      color: var(--accent-text);
      object-fit: cover;
    }
    .nome {
      padding: 0 4px;
      font-size: 14px;
      line-height: 20px;
      font-weight: var(--font-weight-semibold);
    }
    .produto .linha {
      gap: 8px;
      padding-left: 4px;
    }
    .preco {
      font-size: 16px;
    }
    .preco s {
      display: block;
      font-size: 12px;
      font-weight: var(--font-weight-regular);
      color: var(--muted);
    }
    .mais {
      flex: none;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: var(--radius-control);
      background: var(--accent);
      color: var(--accent-contrast);
      font: var(--font-weight-semibold) 24px var(--font);
      cursor: pointer;
    }
    .mais:disabled {
      background: var(--divider);
      color: var(--muted);
      cursor: default;
    }
    .carrinho {
      position: sticky;
      bottom: max(8px, var(--teclado-altura, 0px));
      padding: 12px 12px 12px 16px;
    }
    .carrinho .itens-do-carrinho {
      font-size: 14px;
      color: var(--on-accent-strong-muted);
    }
    .carrinho b {
      font-size: 20px;
    }
    .pedidos {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 52px;
      padding: 0 16px;
      color: var(--ink);
      font-size: 16px;
      font-weight: var(--font-weight-semibold);
      text-decoration: none;
    }
    .pedidos span {
      color: var(--muted);
      font-size: 20px;
    }
  `,
  template: `
    <app-tela
      [tutorial]="tutorial"
      titulo="Loja"
      sobretitulo="Retire na recepção"
      [estado]="vitrine.estado()"
      (tentar)="vitrine.carregar()"
    >
      <div class="chips" role="group" aria-label="Categoria" data-tutorial="categorias">
        <button
          type="button"
          class="chip"
          [attr.aria-pressed]="categoria() === null"
          (click)="categoria.set(null)"
        >
          Tudo
        </button>
        @for (item of categorias(); track item.id) {
          <button
            type="button"
            class="chip"
            [attr.aria-pressed]="categoria() === item.id"
            (click)="categoria.set(item.id)"
          >
            {{ item.nome }}
          </button>
        }
      </div>

      <div class="grade" data-tutorial="produtos">
        @for (produto of produtos(); track produto.id) {
          <section class="cartao produto" [attr.aria-label]="produto.nome">
            @if (produto.fotoUrl) {
              <img class="foto" [src]="produto.fotoUrl" alt="" />
            } @else {
              <div class="foto"><ui-icon name="sacola" [size]="32" /></div>
            }
            <div class="nome">{{ produto.nome }}</div>
            <div class="linha">
              <b class="preco">
                @if (produto.precoComDescontoCentavos < produto.precoCentavos) {
                  <s>{{ reais(produto.precoCentavos) }}</s>
                }
                {{ reais(produto.precoComDescontoCentavos) }}
              </b>
              <button
                type="button"
                class="mais"
                [disabled]="!produto.disponivel"
                [attr.aria-label]="
                  (produto.disponivel ? 'Adicionar ' : 'Esgotado: ') + produto.nome
                "
                (click)="carrinho.adicionar(produto.id)"
              >
                +
              </button>
            </div>
          </section>
        }
      </div>
      @if (produtos().length === 0) {
        <section class="cartao">
          <ui-empty-state heading="Nenhum produto" description="A loja ainda não tem produtos." />
        </section>
      }

      @if (carrinho.quantidade(); as quantidade) {
        <section
          class="cartao cartao--escuro linha carrinho"
          aria-label="Carrinho"
          data-tutorial="carrinho"
        >
          <div aria-live="polite">
            <div class="itens-do-carrinho">
              Carrinho, {{ quantidade }} {{ quantidade === 1 ? 'item' : 'itens' }}
            </div>
            @if (carrinho.cotacao(); as cotacao) {
              <b>{{ reais(cotacao.totalCentavos) }}</b>
            } @else {
              <span>{{ carrinho.cotando() ? 'Calculando…' : 'Total indisponível' }}</span>
            }
          </div>
          <a class="botao botao--acento" routerLink="/loja/carrinho">
            {{ vitrine.dados()?.formas?.pix ? 'Pagar com PIX' : 'Ver carrinho' }}
          </a>
        </section>
      }

      <!-- Fora da referência: só aparece para quem já tem pedido. -->
      @if (pedidos.dados()?.length) {
        <a class="cartao pedidos" routerLink="/loja/pedidos">
          Meus pedidos <span aria-hidden="true">›</span>
        </a>
      }
    </app-tela>
  `,
})
export class LojaPage implements OnInit {
  protected readonly tutorial = TUTORIAL;
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly carrinho = inject(CarrinhoStore);
  protected readonly reais = reais;
  protected readonly vitrine = criarRecurso(() => this.api.get('/api/app/loja/vitrine'));
  protected readonly pedidos = criarRecurso(() => this.api.get('/api/app/loja/pedidos'));
  protected readonly categoria = signal<string | null>(null);

  protected readonly categorias = computed(() => this.vitrine.dados()?.categorias ?? []);

  protected readonly produtos = computed(() => {
    const escolhida = this.categoria();
    return this.categorias()
      .filter((item) => escolhida === null || item.id === escolhida)
      .flatMap((item) => item.produtos);
  });

  ngOnInit(): void {
    void this.vitrine.carregar();
    void this.pedidos.carregar();
    // Preços e estoque podem ter mudado desde a última visita.
    void this.carrinho.cotar();
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { EmptyState } from '@gymos/ui';
import { firstValueFrom } from 'rxjs';
import { CartaoDeCredito, type EscolhaDoCartao } from '../../../core/componentes/cartao-de-credito';
import { Tela } from '../../../core/componentes/tela';
import { reais } from '../../../core/dinheiro';
import { mensagemDaRecusa } from '../../../core/mensagem-da-api';
import { CarrinhoStore } from '../data-access/carrinho.store';

type Forma = Schemas['CompraDto']['forma'];
type Entrega = Schemas['CompraDto']['entrega'];

@Component({
  selector: 'app-carrinho-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CartaoDeCredito, EmptyState, Tela],
  styles: `
    li {
      padding: 12px 0;
    }
    li:first-child {
      border-top: 0;
    }
    .nome {
      font-size: 16px;
      line-height: 24px;
      font-weight: var(--font-weight-bold);
    }
    .quantidade {
      display: flex;
      flex: none;
      align-items: center;
      gap: 12px;
      font-variant-numeric: tabular-nums;
    }
    .quantidade .botao {
      width: 44px;
      padding: 0;
      font-size: 18px;
    }
    .total {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--divider);
      font-size: 18px;
    }
    .opcoes {
      margin-top: 8px;
    }
  `,
  template: `
    <app-tela titulo="Carrinho" voltar="/loja" sobretitulo="Loja">
      @if (carrinho.itens().length === 0) {
        <section class="cartao">
          <ui-empty-state heading="Carrinho vazio" description="Escolha os produtos na loja." />
        </section>
      } @else if (carrinho.cotacao(); as cotacao) {
        <section class="cartao" aria-label="Itens">
          <ul class="itens">
            @for (item of cotacao.itens; track item.produtoId) {
              <li class="linha">
                <div>
                  <div class="nome">{{ item.nome }}</div>
                  <div class="apagado">{{ reais(item.totalCentavos) }}</div>
                  @if (!item.temEstoque) {
                    <div class="recado recado--erro">Sem estoque para esta quantidade.</div>
                  }
                </div>
                <div class="quantidade">
                  <button
                    type="button"
                    class="botao"
                    [attr.aria-label]="'Tirar um ' + item.nome"
                    (click)="carrinho.mudar(item.produtoId, item.quantidade - 1)"
                  >
                    -
                  </button>
                  <b>{{ item.quantidade }}</b>
                  <button
                    type="button"
                    class="botao"
                    [attr.aria-label]="'Pôr mais um ' + item.nome"
                    (click)="carrinho.mudar(item.produtoId, item.quantidade + 1)"
                  >
                    +
                  </button>
                </div>
              </li>
            }
          </ul>
        </section>

        <section class="cartao" aria-label="Total">
          <div class="linha apagado">
            <span>Subtotal</span><span>{{ reais(cotacao.subtotalCentavos) }}</span>
          </div>
          @if (cotacao.descontoCentavos > 0) {
            <div class="linha apagado">
              <span>
                {{
                  cotacao.desconto?.tipo === 'plano_anual'
                    ? 'Desconto do plano anual'
                    : 'Desconto de primeira compra'
                }}
              </span>
              <span>-{{ reais(cotacao.descontoCentavos) }}</span>
            </div>
          }
          <div class="linha total">
            <b>Total</b><b>{{ reais(cotacao.totalCentavos) }}</b>
          </div>
        </section>

        @if (formasDisponiveis().length > 1) {
          <section class="cartao" aria-label="Pagamento">
            <div class="rotulo">Pagamento</div>
            <div class="chips opcoes">
              @for (opcao of formasDisponiveis(); track opcao) {
                <button
                  type="button"
                  class="chip"
                  [attr.aria-pressed]="forma() === opcao"
                  (click)="formaEscolhida.set(opcao)"
                >
                  {{ NOME_DA_FORMA[opcao] }}
                </button>
              }
            </div>
          </section>
        }

        @if (entregasDisponiveis().length > 1) {
          <section class="cartao" aria-label="Entrega">
            <div class="rotulo">Entrega</div>
            <div class="chips opcoes">
              @for (opcao of entregasDisponiveis(); track opcao) {
                <button
                  type="button"
                  class="chip"
                  [attr.aria-pressed]="entrega() === opcao"
                  (click)="entregaEscolhida.set(opcao)"
                >
                  {{ opcao === 'retirada' ? 'Retirar na recepção' : 'Entrega na academia' }}
                </button>
              }
            </div>
          </section>
        }

        @if (erro()) {
          <p class="cartao recado recado--erro" role="alert">{{ erro() }}</p>
        }

        @if (forma() === 'cartao' && entrega()) {
          <section class="cartao" aria-label="Cartão de crédito">
            <div class="rotulo">Cartão de crédito</div>
            <app-cartao-de-credito
              class="opcoes"
              [acao]="'Pagar ' + reais(cotacao.totalCentavos)"
              [valorCentavos]="cotacao.totalCentavos"
              [parcelasMax]="cotacao.formas.cartaoParcelasMax"
              [pausado]="!cotacao.podeFinalizar || enviando()"
              (confirmar)="finalizar($event)"
            />
          </section>
        } @else if (forma() && entrega()) {
          <button
            type="button"
            class="botao botao--acento botao--largo botao--grande botao--preso"
            [disabled]="!cotacao.podeFinalizar || enviando()"
            (click)="finalizar(null)"
          >
            {{ forma() === 'pix' ? 'Pagar com PIX' : 'Fazer pedido' }}
          </button>
        } @else {
          <p class="cartao recado">A loja não está recebendo pedidos pelo app no momento.</p>
        }
      } @else if (carrinho.erro()) {
        <section class="cartao pilha">
          <p class="recado recado--erro" role="alert">{{ carrinho.erro() }}</p>
          <button type="button" class="botao" (click)="carrinho.cotar()">Tentar de novo</button>
          <button type="button" class="botao" (click)="carrinho.limpar()">Esvaziar carrinho</button>
        </section>
      } @else {
        <p class="recado apagado" role="status">Calculando…</p>
      }

      <a class="botao" routerLink="/loja">Voltar para a loja</a>
    </app-tela>
  `,
})
export class CarrinhoPage implements OnInit {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly router = inject(Router);
  protected readonly carrinho = inject(CarrinhoStore);
  protected readonly reais = reais;
  protected readonly NOME_DA_FORMA: Record<Forma, string> = {
    pix: 'PIX',
    cartao: 'Cartão',
    balcao: 'Pagar no balcão',
  };

  protected readonly formaEscolhida = signal<Forma>('pix');
  protected readonly entregaEscolhida = signal<Entrega>('retirada');
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected readonly formasDisponiveis = computed(() => {
    const formas = this.carrinho.cotacao()?.formas;
    const lista: Forma[] = [];
    if (formas?.pix) lista.push('pix');
    if (formas?.cartao) lista.push('cartao');
    if (formas?.pagarNoBalcao) lista.push('balcao');
    return lista;
  });

  protected readonly forma = computed(() => {
    const lista = this.formasDisponiveis();
    return lista.includes(this.formaEscolhida()) ? this.formaEscolhida() : (lista[0] ?? null);
  });

  /** Quem paga no balcão retira no balcão (T29); PIX e cartão pagam pelo app e podem receber. */
  protected readonly entregasDisponiveis = computed(() => {
    const formas = this.carrinho.cotacao()?.formas;
    const lista: Entrega[] = [];
    if (formas?.retiradaNoBalcao) lista.push('retirada');
    if (formas?.entregaNaAcademia && this.forma() !== 'balcao') lista.push('entrega');
    return lista;
  });

  protected readonly entrega = computed(() => {
    const lista = this.entregasDisponiveis();
    return lista.includes(this.entregaEscolhida()) ? this.entregaEscolhida() : (lista[0] ?? null);
  });

  ngOnInit(): void {
    void this.carrinho.cotar();
  }

  /** `cartao` só quando a forma é cartão: o cartão salvo escolhido e as parcelas. */
  protected async finalizar(cartao: EscolhaDoCartao | null): Promise<void> {
    const forma = this.forma();
    const entrega = this.entrega();
    if (!forma || !entrega || this.enviando() || (forma === 'cartao' && !cartao)) {
      return;
    }
    this.enviando.set(true);
    this.erro.set(null);
    try {
      const pedido = await firstValueFrom(
        this.api.post('/api/app/loja/pedidos', {
          itens: this.carrinho.itens(),
          forma,
          entrega,
          ...(cartao ? { cartaoId: cartao.cartaoId, parcelas: cartao.parcelas } : {}),
        }),
      );
      this.carrinho.limpar();
      await this.router.navigate(['/loja/pedidos', pedido.id], { replaceUrl: true });
    } catch (erro) {
      this.erro.set(mensagemDaRecusa(erro));
      void this.carrinho.cotar();
    } finally {
      this.enviando.set(false);
    }
  }
}

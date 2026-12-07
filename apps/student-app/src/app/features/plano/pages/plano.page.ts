import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { type ConfiguracaoDeTutorial, EmptyState, Modal } from '@gymos/ui';
import { Tela } from '../../../core/componentes/tela';
import { PlanoStore } from '../data-access/plano.store';

type Janela = 'forma' | 'segunda-via' | 'trancar' | null;

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'plano', numero: 1, texto: 'Vencimento e renovação' },
    { alvo: 'pagamentos', numero: 2, texto: 'O que você já pagou' },
    { alvo: 'forma', numero: 3, texto: 'Troque como você paga' },
    { alvo: 'acoes', numero: 4, texto: 'Segunda via e trancamento' },
  ],
};

@Component({
  selector: 'app-plano-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Modal, Tela],
  providers: [PlanoStore],
  styles: `
    .cartao--escuro {
      padding: 18px;
    }
    .vence {
      margin-top: 4px;
      font-size: 22px;
      font-weight: var(--font-weight-bold);
    }
    .resumo {
      margin-top: 2px;
      font-size: 13px;
      color: var(--nav-card-fg);
    }
    .renovar {
      height: 48px;
      margin-top: 14px;
    }
    .itens {
      margin-top: 6px;
    }
    li {
      padding: 10px 0;
    }
    .mes,
    .forma {
      font-size: 15px;
      font-weight: var(--font-weight-bold);
    }
    .forma {
      margin-top: 4px;
    }
    .valor {
      display: flex;
      gap: 10px;
      align-items: center;
      font-size: 14px;
    }
    .situacao {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 20px;
      background: var(--badge-ok-bg);
      color: var(--badge-ok-fg);
      font-size: 12px;
      font-weight: var(--font-weight-semibold);
    }
    .situacao--estornado {
      background: var(--badge-off-bg);
      color: var(--badge-off-fg);
    }
    .trocar {
      min-height: 40px;
    }
    .acoes {
      display: flex;
      gap: 10px;
    }
    .acoes .botao {
      flex: 1;
    }
    textarea,
    input {
      width: 100%;
      box-sizing: border-box;
      padding: 12px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface);
      color: var(--ink);
      font: 16px var(--font);
    }
  `,
  template: `
    <app-tela
      [tutorial]="tutorial"
      titulo="Meu plano"
      voltar="/mais"
      [estado]="store.recurso.estado()"
      (tentar)="store.recurso.carregar()"
    >
      @if (store.recado(); as recado) {
        <p class="cartao recado" [class.recado--erro]="recado.erro" role="status">
          {{ recado.texto }}
        </p>
      }

      @if (store.plano(); as plano) {
        <section class="cartao cartao--escuro" aria-label="Seu plano" data-tutorial="plano">
          <div class="rotulo">{{ plano.rotulo }}</div>
          <div class="vence">{{ plano.titulo }}</div>
          <div class="resumo">{{ plano.resumo }}</div>
          @if (plano.podeRenovar) {
            <button
              type="button"
              class="botao botao--acento botao--largo renovar"
              [disabled]="store.ocupado()"
              (click)="store.renovar()"
            >
              Renovar com 1 toque
            </button>
          }
        </section>
      } @else {
        <section class="cartao">
          <ui-empty-state
            heading="Nenhum plano ativo"
            description="Fale com a recepção para escolher o seu plano."
          />
        </section>
      }

      <section class="cartao" aria-label="Pagamentos" data-tutorial="pagamentos">
        <div class="rotulo">Pagamentos</div>
        <ul class="itens">
          @for (pagamento of store.pagamentos(); track pagamento.id) {
            <li class="linha">
              <div>
                <div class="mes">{{ pagamento.mes }}</div>
                <div class="apagado">{{ pagamento.forma }}</div>
              </div>
              <div class="valor">
                <b>{{ pagamento.valor }}</b>
                <span class="situacao" [class.situacao--estornado]="pagamento.estornado">
                  {{ pagamento.estornado ? 'Estornado' : 'Pago' }}
                </span>
              </div>
            </li>
          } @empty {
            <li class="apagado">Nenhum pagamento por enquanto.</li>
          }
        </ul>
      </section>

      <section class="cartao" aria-label="Forma de pagamento" data-tutorial="forma">
        <div class="linha">
          <div>
            <div class="rotulo">Forma de pagamento</div>
            <div class="forma">{{ store.forma() }}</div>
          </div>
          <button type="button" class="botao trocar" (click)="abrir('forma')">Trocar</button>
        </div>
      </section>

      <div class="acoes" data-tutorial="acoes">
        <button type="button" class="botao" (click)="abrir('segunda-via')">Segunda via</button>
        @if (store.plano()?.podeTrancar) {
          <button type="button" class="botao" (click)="abrir('trancar')">Trancar plano</button>
        }
      </div>
    </app-tela>

    @if (janela() === 'forma') {
      <ui-modal [open]="true" (openChange)="fechar()" heading="Trocar forma de pagamento">
        <div class="pilha">
          <button type="button" class="botao" [disabled]="store.ocupado()" (click)="trocar('pix')">
            PIX
          </button>
          <button
            type="button"
            class="botao"
            [disabled]="store.ocupado()"
            (click)="trocar('boleto')"
          >
            Boleto
          </button>
          <p class="recado apagado">Para pagar com cartão, cadastre-o na recepção.</p>
        </div>
      </ui-modal>
    }

    @if (janela() === 'segunda-via') {
      <ui-modal [open]="true" (openChange)="fechar()" heading="Segunda via">
        <div class="pilha">
          @if (store.cobranca(); as cobranca) {
            @if (cobranca.pixCopiaECola; as pix) {
              <label for="pix">PIX copia e cola</label>
              <textarea id="pix" rows="4" readonly [value]="pix"></textarea>
              <button type="button" class="botao botao--escuro" (click)="copiar(pix)">
                {{ copiado() ? 'Copiado' : 'Copiar código' }}
              </button>
            }
            @if (cobranca.linhaDigitavel; as linha) {
              <label for="boleto">Linha digitável</label>
              <textarea id="boleto" rows="3" readonly [value]="linha"></textarea>
              <button type="button" class="botao botao--escuro" (click)="copiar(linha)">
                {{ copiado() ? 'Copiado' : 'Copiar linha' }}
              </button>
            }
            @if (cobranca.url; as url) {
              <a class="botao" [href]="url" target="_blank" rel="noopener">
                Abrir página de pagamento
              </a>
            }
          } @else if (store.parcelaEmAberto(); as parcela) {
            <p class="recado">{{ parcela.texto }}</p>
            <button
              type="button"
              class="botao botao--escuro"
              [disabled]="store.ocupado()"
              (click)="store.segundaVia(parcela.id, 'pix')"
            >
              Gerar PIX
            </button>
            <button
              type="button"
              class="botao"
              [disabled]="store.ocupado()"
              (click)="store.segundaVia(parcela.id, 'boleto')"
            >
              Gerar boleto
            </button>
          } @else {
            <p class="recado">Nenhuma mensalidade em aberto.</p>
          }
          @if (store.recado()?.erro) {
            <p class="recado recado--erro" role="alert">{{ store.recado()?.texto }}</p>
          }
        </div>
      </ui-modal>
    }

    @if (janela() === 'trancar') {
      <ui-modal [open]="true" (openChange)="fechar()" heading="Trancar plano">
        <form class="pilha" (submit)="trancar($event, dias.value)">
          <label for="dias">Por quantos dias? (até {{ store.plano()?.maximoDeDias }})</label>
          <input
            #dias
            id="dias"
            type="number"
            inputmode="numeric"
            enterkeyhint="done"
            min="1"
            required
            [max]="store.plano()?.maximoDeDias ?? null"
          />
          <p class="recado apagado">A vigência é estendida pelo mesmo número de dias.</p>
          <button type="submit" class="botao botao--escuro" [disabled]="store.ocupado()">
            Confirmar trancamento
          </button>
        </form>
      </ui-modal>
    }
  `,
})
export class PlanoPage implements OnInit {
  protected readonly tutorial = TUTORIAL;
  protected readonly store = inject(PlanoStore);
  protected readonly janela = signal<Janela>(null);
  protected readonly copiado = signal(false);

  ngOnInit(): void {
    void this.store.recurso.carregar();
  }

  protected abrir(janela: Janela): void {
    this.store.recado.set(null);
    this.store.cobranca.set(null);
    this.copiado.set(false);
    this.janela.set(janela);
  }

  protected fechar(): void {
    this.janela.set(null);
  }

  protected async trocar(forma: 'pix' | 'boleto'): Promise<void> {
    await this.store.trocarForma(forma);
    this.fechar();
  }

  protected async trancar(evento: Event, dias: string): Promise<void> {
    evento.preventDefault();
    const total = Number(dias);
    if (Number.isInteger(total) && total > 0) {
      await this.store.trancar(total);
      this.fechar();
    }
  }

  protected async copiar(texto: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set(true);
    } catch {
      // Sem acesso à área de transferência: o texto continua na tela para copiar à mão.
    }
  }
}

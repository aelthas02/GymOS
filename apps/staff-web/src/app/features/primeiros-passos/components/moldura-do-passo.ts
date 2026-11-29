import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { KeyboardSafe } from '@gymos/shared-forms';
import { Button, ErrorState, NoPermissionState, Skeleton, Stepper } from '@gymos/ui';
import { AuthStore } from '../../../core/sessao/auth.store';
import type { EstadoDoBloco } from '../../configuracoes/data-access/recurso';
import { larguraDoProgresso, PASSOS, TOTAL_DE_PASSOS } from '../utils/passos';
import { PaginaDoAssistente } from './pagina-do-assistente';

/**
 * A moldura dos passos 1 a 5: saudação, "Seu progresso" com o Stepper e o cartão do passo com
 * "Pular por agora", Voltar e Continuar. O conteúdo do passo é projetado dentro do formulário.
 */
@Component({
  selector: 'app-moldura-do-passo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PaginaDoAssistente,
    KeyboardSafe,
    Stepper,
    Button,
    Skeleton,
    ErrorState,
    NoPermissionState,
  ],
  styles: `
    h1 {
      margin: 0;
      font-size: 26px;
      font-weight: var(--font-weight-bold);
    }
    .moldura__saudacao p {
      margin: 4px 0 0;
      color: var(--muted);
      font-size: 14px;
    }
    .moldura__corpo {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      align-items: flex-start;
    }
    aside {
      box-sizing: border-box;
      flex: 0 0 260px;
      align-self: flex-start;
      padding: 18px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    .moldura__titulo-do-progresso {
      margin-bottom: 6px;
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .moldura__barra {
      height: 8px;
      margin-bottom: 14px;
      border-radius: 4px;
      background: var(--divider);
    }
    .moldura__barra div {
      height: 8px;
      border-radius: 4px;
      background: var(--accent);
    }
    section {
      box-sizing: border-box;
      flex: 1 1 520px;
      min-width: 0;
      padding: 24px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    .moldura__numero {
      color: var(--muted);
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    h2 {
      margin: 4px 0 6px;
      font-size: 22px;
      font-weight: var(--font-weight-bold);
    }
    .moldura__descricao {
      margin: 0 0 16px;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.5;
    }
    .moldura__erro {
      margin: 16px 0 0;
      padding: 12px 14px;
      border-radius: 12px;
      background: var(--badge-late-bg);
      color: var(--badge-late-fg);
      font-size: 13px;
      line-height: 1.5;
    }
    .moldura__rodape {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      justify-content: space-between;
      margin-top: 24px;
    }
    .moldura__pular {
      align-self: center;
      min-height: 40px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--ink);
      font: var(--font-weight-semibold) 14px var(--font);
      text-decoration: underline;
      cursor: pointer;
    }
    .moldura__pular:disabled {
      cursor: not-allowed;
      opacity: 0.55;
    }
    .moldura__pular:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .moldura__acoes {
      display: flex;
      gap: 10px;
    }
    /* Os botões do protótipo não têm a borda transparente do ui-button. */
    :host ::ng-deep ui-button .ui-button--accent,
    :host ::ng-deep ui-button .ui-button--primary {
      border-width: 0;
    }
  `,
  template: `
    <app-pagina-do-assistente>
      <div class="moldura__saudacao">
        <h1>Bem-vinda, {{ nome() }}</h1>
        <p>Leva cerca de 10 minutos. Você pode mudar tudo depois em Configurações.</p>
      </div>
      <div class="moldura__corpo">
        <aside aria-label="Seu progresso">
          <div class="moldura__titulo-do-progresso">Seu progresso</div>
          <div class="moldura__barra" aria-hidden="true">
            <div [style.width.%]="largura()"></div>
          </div>
          <ui-stepper label="Passos da configuração" [steps]="passos" [current]="passo() - 1" />
        </aside>
        <section [attr.aria-labelledby]="idDoTitulo">
          <div class="moldura__numero">Passo {{ passo() }} de {{ total }}</div>
          <h2 [id]="idDoTitulo">{{ titulo() }}</h2>
          <p class="moldura__descricao">{{ descricao() }}</p>
          @switch (estado()) {
            @case ('carregando') {
              <div aria-busy="true"><ui-skeleton height="220px" /></div>
            }
            @case ('erro') {
              <ui-error-state
                heading="Não foi possível carregar este passo"
                description="Confira a conexão e tente de novo."
                (retry)="tentarDeNovo.emit()"
              />
            }
            @case ('sem-permissao') {
              <ui-no-permission-state />
            }
            @default {
              <form appKeyboardSafe novalidate (submit)="$event.preventDefault()">
                <ng-content />
              </form>
              @if (erro()) {
                <p class="moldura__erro" role="alert">{{ erro() }}</p>
              }
              <div class="moldura__rodape">
                <button
                  type="button"
                  class="moldura__pular"
                  [disabled]="ocupado()"
                  (click)="pular.emit()"
                >
                  Pular por agora
                </button>
                <div class="moldura__acoes">
                  @if (passo() > 1) {
                    <ui-button
                      size="lg"
                      variant="outline"
                      [disabled]="ocupado()"
                      (click)="voltar.emit()"
                    >
                      Voltar
                    </ui-button>
                  }
                  <ui-button
                    size="lg"
                    variant="accent"
                    [loading]="ocupado()"
                    (click)="continuar.emit()"
                  >
                    {{ passo() === total ? 'Concluir' : 'Continuar' }}
                  </ui-button>
                </div>
              </div>
            }
          }
        </section>
      </div>
    </app-pagina-do-assistente>
  `,
})
export class MolduraDoPasso {
  private readonly auth = inject(AuthStore);

  readonly passo = input.required<number>();
  readonly titulo = input.required<string>();
  readonly descricao = input.required<string>();
  readonly estado = input<EstadoDoBloco>('pronto');
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);

  readonly continuar = output<void>();
  readonly voltar = output<void>();
  readonly pular = output<void>();
  readonly tentarDeNovo = output<void>();

  protected readonly passos = PASSOS;
  protected readonly total = TOTAL_DE_PASSOS;
  protected readonly idDoTitulo = 'titulo-do-passo';
  protected readonly nome = computed(() => this.auth.perfil()?.nome?.split(' ')[0] ?? '');
  protected readonly largura = computed(() => larguraDoProgresso(this.passo()));
}

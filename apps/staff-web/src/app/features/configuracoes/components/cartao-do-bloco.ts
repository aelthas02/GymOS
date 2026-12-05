import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { KeyboardSafe } from '@gymos/shared-forms';
import { Badge, Button, ErrorState, NoPermissionState, Skeleton } from '@gymos/ui';
import type { EstadoDoBloco } from '../data-access/recurso';

let proximo = 0;

/**
 * Cartão de um bloco: título, marcação de permissão, estados obrigatórios e o "Salvar" próprio (só
 * para quem pode editar). O conteúdo projetado fica dentro do formulário do bloco.
 */
@Component({
  selector: 'app-cartao-do-bloco',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge, Button, ErrorState, NoPermissionState, Skeleton, KeyboardSafe],
  styles: `
    :host {
      display: flex;
      /* Na linha de três colunas, o cartão acompanha o mais alto. */
      flex: 1 0 auto;
      flex-direction: column;
      min-width: 0;
    }
    section {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 14px;
      padding: var(--card-padding);
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
    }
    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: var(--font-weight-bold);
    }
    p {
      margin: 3px 0 0;
      color: var(--muted);
      font-size: 13px;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .cartao__aviso {
      padding: 12px;
      border: 1px solid var(--state-error-border);
      border-radius: var(--radius-control);
      background: var(--badge-late-bg);
      color: var(--badge-late-fg);
      font-size: 13px;
      line-height: 1.5;
    }
    .cartao__salvar {
      display: flex;
      justify-content: flex-end;
    }
    /* O botão de acento do protótipo não tem a borda transparente do ui-button. */
    :host ::ng-deep ui-button .ui-button--accent {
      border-width: 0;
    }
  `,
  template: `
    <section [attr.aria-labelledby]="idDoTitulo">
      <header>
        <div>
          <h2 [id]="idDoTitulo">{{ titulo() }}</h2>
          <p>{{ subtitulo() }}</p>
        </div>
        <ui-badge [variant]="podeEditar() ? 'ok' : 'off'">
          {{ podeEditar() ? 'Você pode editar' : 'Somente leitura' }}
        </ui-badge>
      </header>
      @switch (estado()) {
        @case ('carregando') {
          <div aria-busy="true">
            <ui-skeleton height="160px" />
          </div>
        }
        @case ('erro') {
          <ui-error-state
            heading="Não foi possível carregar este bloco"
            description="Confira a conexão e tente de novo."
            (retry)="tentarDeNovo.emit()"
          />
        }
        @case ('sem-permissao') {
          <ui-no-permission-state />
        }
        @default {
          <form appKeyboardSafe novalidate (submit)="enviar($event)">
            <ng-content />
            @if (erroAoSalvar()) {
              <div class="cartao__aviso" role="alert">{{ erroAoSalvar() }}</div>
            }
            @if (podeEditar()) {
              <div class="cartao__salvar">
                <ui-button type="submit" variant="accent" size="lg" [loading]="salvando()">
                  {{ rotuloDoBotao() }}
                </ui-button>
              </div>
            }
          </form>
        }
      }
    </section>
  `,
})
export class CartaoDoBloco {
  readonly titulo = input.required<string>();
  readonly subtitulo = input.required<string>();
  readonly podeEditar = input.required<boolean>();
  readonly estado = input<EstadoDoBloco>('pronto');
  readonly salvando = input(false);
  readonly rotuloDoBotao = input('Salvar');
  readonly erroAoSalvar = input<string | null>(null);

  readonly salvar = output<void>();
  readonly tentarDeNovo = output<void>();

  protected readonly idDoTitulo = `bloco-${++proximo}-titulo`;

  protected enviar(evento: Event): void {
    evento.preventDefault();
    if (this.podeEditar()) {
      this.salvar.emit();
    }
  }
}

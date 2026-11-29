import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Badge, Button, EmptyState } from '@gymos/ui';
import type { PendenciaDoInicio } from '../data-access/inicio.store';

/** "Precisa da sua atenção": a lista já vem ordenada da API. */
@Component({
  selector: 'app-precisa-de-atencao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge, Button, EmptyState],
  styles: `
    :host {
      display: block;
      min-width: 0;
      padding: 20px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 12px;
    }
    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: var(--font-weight-bold);
    }
    header p {
      margin: 3px 0 0;
      color: var(--muted);
      font-size: 13px;
    }
    header span {
      color: var(--muted);
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
      white-space: nowrap;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 0;
      border-top: 1px solid var(--divider);
    }
    .texto,
    .acao {
      display: flex;
      align-items: center;
    }
    .texto {
      gap: 12px;
      min-width: 0;
    }
    .acao {
      gap: 10px;
    }
    .ponto {
      flex: none;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--chart-3);
    }
    .ponto--urgente {
      background: var(--chart-negative);
    }
    .titulo {
      font-size: 14px;
      font-weight: var(--font-weight-semibold);
    }
    .detalhe {
      color: var(--muted);
      font-size: 13px;
    }
  `,
  template: `
    <header>
      <div>
        <h2>Precisa da sua atenção</h2>
        <p>Atrasado e para os próximos dias</p>
      </div>
      <span>{{ contagem() }}</span>
    </header>
    @if (pendencias().length === 0) {
      <ui-empty-state
        heading="Nada pendente por agora"
        description="O que precisar de você aparece aqui."
      />
    } @else {
      <ul>
        @for (pendencia of pendencias(); track pendencia.id) {
          <li>
            <div class="texto">
              <span
                class="ponto"
                aria-hidden="true"
                [class.ponto--urgente]="pendencia.prioridade === 'urgente'"
              ></span>
              <div>
                <div class="titulo">{{ pendencia.titulo }}</div>
                <div class="detalhe">{{ pendencia.detalhe }}</div>
              </div>
            </div>
            <div class="acao">
              <ui-badge [variant]="pendencia.prioridade === 'urgente' ? 'late' : 'soon'">
                {{ pendencia.badge }}
              </ui-badge>
              <ui-button variant="outline" (click)="resolver.emit(pendencia)">
                {{ pendencia.acao.rotulo }}
              </ui-button>
            </div>
          </li>
        }
      </ul>
    }
  `,
})
export class PrecisaDeAtencao {
  readonly pendencias = input.required<readonly PendenciaDoInicio[]>();
  readonly resolver = output<PendenciaDoInicio>();

  protected readonly contagem = computed(() => {
    const total = this.pendencias().length;
    return `${total} ${total === 1 ? 'item' : 'itens'}`;
  });
}

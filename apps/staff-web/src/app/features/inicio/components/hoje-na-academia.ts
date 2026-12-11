import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { HojeNaAcademia } from '../data-access/inicio.store';

/** "Hoje na academia": só o que os provedores ativos trouxeram. */
@Component({
  selector: 'app-hoje-na-academia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-width: 0;
      padding: 20px;
      border-radius: var(--radius-card);
      border: 1px solid var(--inverse-border);
      background: var(--nav-bg);
      color: var(--nav-strong);
    }
    h2 {
      margin: 0 0 12px;
      font-size: 16px;
      font-weight: var(--font-weight-bold);
    }
    .indicadores {
      display: flex;
      gap: 10px;
      margin: 0;
    }
    .indicador {
      display: flex;
      flex: 1;
      flex-direction: column-reverse;
      justify-content: flex-end;
      min-width: 0;
      padding: 12px;
      border-radius: 12px;
      background: var(--nav-card-bg);
    }
    dd {
      margin: 0;
      color: var(--accent);
      font-size: 26px;
      font-weight: var(--font-weight-bold);
    }
    dt {
      margin-top: 2px;
      color: var(--nav-card-fg);
      font-size: 12px;
    }
    h3 {
      margin: 14px 0 0;
      color: var(--nav-muted);
      font-size: 12px;
      font-weight: var(--font-weight-regular);
      letter-spacing: 1px;
      text-transform: uppercase;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .item {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 0;
      border-top: 1px solid color-mix(in srgb, var(--nav-muted) 14%, var(--nav-bg));
      font-size: 13px;
    }
    .item__texto {
      color: var(--nav-card-fg);
    }
    .item__complemento {
      color: var(--nav-muted);
    }
    .item__complemento--alerta {
      color: color-mix(in srgb, var(--chart-negative) 55%, var(--nav-strong));
    }
    .etiquetas {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
    .etiquetas li {
      padding: 4px 10px;
      border-radius: 20px;
      background: var(--nav-card-bg);
      font-size: 12px;
    }
  `,
  template: `
    <h2>Hoje na academia</h2>
    @if (hoje().indicadores.length > 0) {
      <dl class="indicadores">
        @for (indicador of hoje().indicadores; track indicador.chave) {
          <div class="indicador">
            <dt>{{ indicador.rotulo }}</dt>
            <dd>{{ indicador.valor }}</dd>
          </div>
        }
      </dl>
    }
    @for (lista of hoje().listas; track lista.chave) {
      <h3>{{ lista.titulo }}</h3>
      <ul>
        @for (item of lista.itens; track $index) {
          <li class="item">
            <span>
              <b>{{ item.destaque }}</b>&ngsp;<span class="item__texto">{{ item.texto }}</span>
            </span>
            <span class="item__complemento" [class.item__complemento--alerta]="item.alerta">
              {{ item.complemento }}
            </span>
          </li>
        }
      </ul>
    }
    @for (grupo of hoje().etiquetas; track grupo.chave) {
      <h3>{{ grupo.titulo }}</h3>
      <ul class="etiquetas">
        @for (etiqueta of grupo.itens; track $index) {
          <li>{{ etiqueta }}</li>
        }
      </ul>
    }
  `,
})
export class HojeNaAcademiaCartao {
  readonly hoje = input.required<HojeNaAcademia>();
}

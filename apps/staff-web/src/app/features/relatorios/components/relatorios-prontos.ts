import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { ChaveDeTabela, OpcoesDosRelatorios } from '../models/relatorios';
import { ESTILOS_DO_BOTAO, ESTILOS_DO_CARTAO } from './estilos-do-relatorio';

@Component({
  selector: 'app-relatorios-prontos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ${ESTILOS_DO_CARTAO}
    ${ESTILOS_DO_BOTAO}
    :host {
      display: block;
    }
    .grupos {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
    }
    .grupo {
      flex: 1 1 190px;
      min-width: 0;
    }
    h3 {
      margin: 0 0 6px;
      font-size: 12px;
      font-weight: var(--font-weight-bold);
      letter-spacing: 1px;
      text-transform: uppercase;
      color: var(--muted);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 0;
      border-top: 1px solid var(--divider);
      font-size: 14px;
    }
    li .link {
      align-self: flex-start;
    }
  `,
  template: `
    <section class="cartao">
      <div class="cartao__topo">
        <h2>Relatórios prontos</h2>
        <p class="cartao__sub">
          Escolha um para abrir com os filtros ao lado. Todos podem ser impressos e exportados.
        </p>
      </div>
      <div class="grupos">
        @for (grupo of grupos(); track grupo.titulo) {
          <div class="grupo">
            <h3>{{ grupo.titulo }}</h3>
            <ul>
              @for (item of grupo.itens; track item.chave) {
                <li>
                  <span>{{ item.titulo }}</span>
                  <button
                    type="button"
                    class="link"
                    [attr.aria-label]="'Abrir ' + item.titulo"
                    (click)="abrir.emit(item.chave)"
                  >
                    Abrir
                  </button>
                </li>
              }
            </ul>
          </div>
        }
      </div>
    </section>
  `,
})
export class RelatoriosProntos {
  readonly grupos = input.required<OpcoesDosRelatorios['prontos']>();
  readonly abrir = output<ChaveDeTabela>();
}

import { ChangeDetectionStrategy, Component, input, type OnInit, output } from '@angular/core';
import { ErrorState, Skeleton } from '@gymos/ui';
import type { Bloco, EstadoDoItem } from '../models/relatorios';
import { ESTILOS_DO_CARTAO } from './estilos-do-relatorio';
import { GraficoDoRelatorio } from './graficos-do-relatorio';

/** O cartão de um bloco. Avisa quando aparece (`@defer`), e a página então busca os dados dele. */
@Component({
  selector: 'app-cartao-de-bloco',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GraficoDoRelatorio, Skeleton, ErrorState],
  styles: `
    ${ESTILOS_DO_CARTAO}
    :host {
      display: flex;
      flex: 1 1 260px;
      min-width: 0;
    }
    .cartao {
      flex: 1;
    }
  `,
  template: `
    @let item = estado();
    <section class="cartao" [attr.aria-label]="titulo()">
      <div class="cartao__topo">
        @if (item?.estado === 'pronto') {
          <h2>{{ item.dados.titulo }}</h2>
          <p class="cartao__sub">{{ item.dados.subtitulo }}</p>
        } @else {
          <h2>{{ titulo() }}</h2>
        }
      </div>
      @switch (item?.estado) {
        @case ('erro') {
          <ui-error-state
            heading="Não foi possível carregar este gráfico"
            (retry)="tentar.emit()"
          />
        }
        @case ('pronto') {
          @if (item?.estado === 'pronto') {
            <app-grafico-do-relatorio [bloco]="item.dados" />
          }
        }
        @default {
          <div aria-busy="true"><ui-skeleton height="122px" /></div>
        }
      }
    </section>
  `,
})
export class CartaoDeBloco implements OnInit {
  readonly titulo = input.required<string>();
  readonly estado = input<EstadoDoItem<Bloco>>();
  readonly visivel = output<void>();
  readonly tentar = output<void>();

  ngOnInit(): void {
    this.visivel.emit();
  }
}

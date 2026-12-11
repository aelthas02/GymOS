import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Button, PageHeader } from '@gymos/ui';
import { NavegacaoDoFinanceiro } from './navegacao-do-financeiro';

/**
 * Cabeçalho comum das telas do Financeiro: título, "Ver relatório financeiro", ajuda e a
 * navegação em grupos (Receber, Pagar, Caixa, Análises). Os botões extras da tela entram no
 * slot `[acoes]`.
 */
@Component({
  selector: 'app-cabecalho-do-financeiro',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, NavegacaoDoFinanceiro, Button],
  styles: `
    :host {
      display: contents;
    }
    /* Botões da tela e "Ver relatório financeiro" em linha, com o vão padrão do cabeçalho. */
    .cabecalho__acoes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      justify-content: flex-end;
    }
  `,
  template: `
    <ui-page-header heading="Financeiro" [subtitle]="subtitulo()" (helpClick)="ajuda.emit()">
      <div actions class="cabecalho__acoes">
        <ng-content select="[acoes]" />
        <ui-button (click)="relatorio.emit()">Ver relatório financeiro</ui-button>
      </div>
    </ui-page-header>

    <app-navegacao-do-financeiro data-tutorial="abas" />
  `,
})
export class CabecalhoDoFinanceiro {
  readonly subtitulo = input.required<string>();
  readonly ajuda = output<void>();
  readonly relatorio = output<void>();
}

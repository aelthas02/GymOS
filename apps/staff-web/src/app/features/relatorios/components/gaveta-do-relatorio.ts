import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ErrorState, Modal, Skeleton } from '@gymos/ui';
import type { FormatoDeExportacao, Gaveta } from '../models/relatorios';
import { periodoEmTexto } from '../utils/relatorios';
import { ESTILOS_DO_BOTAO } from './estilos-do-relatorio';
import { GradeDoRelatorio } from './grade-do-relatorio';

/** "Abrir" e "Detalhar": a tabela numa gaveta, com impressão e exportação só dela. */
@Component({
  selector: 'app-gaveta-do-relatorio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal, Skeleton, ErrorState, GradeDoRelatorio],
  styles: `
    ${ESTILOS_DO_BOTAO}
    /* As tabelas precisam de mais largura que a gaveta padrão. */
    ::ng-deep app-gaveta-do-relatorio .ui-modal__panel.ui-modal__panel--drawer {
      width: min(760px, 100%);
    }
    .sub {
      margin: 0 0 8px;
      font-size: 13px;
      color: var(--muted);
    }
  `,
  template: `
    @let atual = gaveta();
    @if (atual) {
      <ui-modal variant="drawer" [open]="true" [heading]="titulo()" (openChange)="fechar.emit()">
        <p class="sub">Período: {{ periodo() }}</p>
        @switch (atual.tabela.estado) {
          @case ('carregando') {
            <div aria-busy="true"><ui-skeleton height="160px" /></div>
          }
          @case ('erro') {
            <ui-error-state heading="Não foi possível abrir o relatório" (retry)="tentar.emit()" />
          }
          @default {
            @if (atual.tabela.estado === 'pronto') {
              <p class="sub">{{ atual.tabela.dados.subtitulo }}</p>
              <app-grade-do-relatorio [tabela]="atual.tabela.dados" />
            }
          }
        }
        <ng-container footer>
          <button type="button" class="botao" (click)="imprimir.emit()">Imprimir</button>
          <button
            type="button"
            class="botao"
            [disabled]="exportando() !== null"
            (click)="exportar.emit('pdf')"
          >
            {{ exportando() === 'pdf' ? 'Gerando…' : 'PDF' }}
          </button>
          <button
            type="button"
            class="botao"
            [disabled]="exportando() !== null"
            (click)="exportar.emit('xlsx')"
          >
            {{ exportando() === 'xlsx' ? 'Gerando…' : 'Excel' }}
          </button>
        </ng-container>
      </ui-modal>
    }
  `,
})
export class GavetaDoRelatorio {
  readonly gaveta = input<Gaveta | null>(null);
  readonly titulo = input('');
  readonly exportando = input<FormatoDeExportacao | null>(null);
  readonly fechar = output<void>();
  readonly tentar = output<void>();
  readonly imprimir = output<void>();
  readonly exportar = output<FormatoDeExportacao>();

  protected periodo(): string {
    const filtros = this.gaveta()?.filtros;
    return filtros ? periodoEmTexto(filtros.de, filtros.ate) : '';
  }
}

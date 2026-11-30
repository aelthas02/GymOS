import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { Tabela } from '../models/relatorios';
import { textoDaCelula } from '../utils/relatorios';
import { ESTILOS_DO_BOTAO } from './estilos-do-relatorio';

/** A grade de uma tabela de relatório: primeira e última coluna em destaque, total no fim. */
@Component({
  selector: 'app-grade-do-relatorio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ${ESTILOS_DO_BOTAO}
    :host {
      display: block;
      overflow-x: auto;
    }
    .grade {
      min-width: var(--largura-minima);
    }
    .linha {
      display: grid;
      grid-template-columns: var(--colunas);
      gap: 10px;
      align-items: center;
      padding: 11px 16px;
      border-top: 1px solid var(--divider);
      font-size: 14px;
    }
    .linha > * {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .linha--topo {
      padding: 10px 16px;
      border-top: 0;
      font-size: 12px;
      font-weight: var(--font-weight-semibold);
      letter-spacing: 0.8px;
      text-transform: uppercase;
      color: var(--muted);
    }
    .linha--total {
      padding: 12px 16px;
      border-top: 2px solid var(--ink);
      background: var(--page);
      font-weight: var(--font-weight-bold);
    }
    .forte {
      font-weight: var(--font-weight-bold);
    }
    .linha .link {
      justify-self: start;
    }
    .vazio {
      margin: 0;
      padding: 20px 16px;
      border-top: 1px solid var(--divider);
      font-size: 13px;
      color: var(--muted);
    }
  `,
  template: `
    @if (tabela().aviso; as aviso) {
      <p class="vazio" role="status">{{ aviso }}</p>
    }
    @if (celulas().length > 0) {
      <div
        class="grade"
        role="table"
        [attr.aria-label]="tabela().titulo"
        [style.--colunas]="colunas()"
        [style.--largura-minima]="larguraMinima()"
      >
        <div class="linha linha--topo" role="row">
          @for (coluna of tabela().colunas; track coluna.chave) {
            <span role="columnheader">{{ coluna.rotulo }}</span>
          }
          @if (comDetalhe()) {
            <span role="columnheader"><span class="ui-sr-only">Detalhes</span></span>
          }
        </div>
        @for (linha of celulas(); track linha.id) {
          <div class="linha" role="row">
            @for (celula of linha.textos; track $index; let primeira = $first, ultima = $last) {
              <span role="cell" [class.forte]="primeira || (ultima && destacarUltima())">{{
                celula
              }}</span>
            }
            @if (comDetalhe()) {
              <span role="cell">
                @if (linha.detalhe; as detalhe) {
                  <button
                    type="button"
                    class="link nao-imprimir"
                    [attr.aria-label]="'Detalhar ' + linha.textos[0]"
                    (click)="detalhar.emit(detalhe)"
                  >
                    Detalhar
                  </button>
                }
              </span>
            }
          </div>
        }
        @if (total(); as textos) {
          <div class="linha linha--total" role="row">
            @for (celula of textos; track $index) {
              <span role="cell">{{ celula }}</span>
            }
            @if (comDetalhe()) {
              <span></span>
            }
          </div>
        }
      </div>
    } @else if (!tabela().aviso) {
      <p class="vazio" role="status">Sem dados no período.</p>
    }
  `,
})
export class GradeDoRelatorio {
  readonly tabela = input.required<Tabela>();
  readonly detalhar = output<{ de: string; ate: string }>();

  protected readonly comDetalhe = computed(() => this.tabela().linhas.some((l) => l.detalhe));
  /** No relatório financeiro, a líquida (última coluna) fica em negrito. */
  protected readonly destacarUltima = computed(() => this.tabela().chave === 'financeiro-por-mes');

  protected readonly colunas = computed(() => {
    const outras = Math.max(0, this.tabela().colunas.length - 1);
    return [
      'minmax(70px, 0.6fr)',
      ...(outras > 0 ? [`repeat(${outras}, minmax(100px, 1fr))`] : []),
      ...(this.comDetalhe() ? ['90px'] : []),
    ].join(' ');
  });

  protected readonly larguraMinima = computed(
    () => `${Math.min(640, 140 * this.tabela().colunas.length)}px`,
  );

  protected readonly celulas = computed(() => {
    const { colunas, linhas } = this.tabela();
    return linhas.map((linha) => ({
      id: linha.id,
      detalhe: linha.detalhe,
      textos: colunas.map((coluna) => textoDaCelula(coluna, linha.celulas)),
    }));
  });

  protected readonly total = computed(() => {
    const { colunas, total } = this.tabela();
    return total
      ? colunas.map((coluna) => (total[coluna.chave] == null ? '' : textoDaCelula(coluna, total)))
      : null;
  });
}

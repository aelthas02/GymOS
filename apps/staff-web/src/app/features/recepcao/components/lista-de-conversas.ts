import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Badge } from '@gymos/ui';
import type { ContadoresDeConversa, Conversa, FiltroDeConversa } from '../models/recepcao';
import { SELOS } from '../utils/apresentacao';

/** A coluna "Conversas": busca, filtros com contadores e a lista. */
@Component({
  selector: 'app-lista-de-conversas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 14px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    input {
      width: 100%;
      height: 44px;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
    }
    input::placeholder {
      color: var(--muted);
      opacity: 1;
    }
    input:focus-visible,
    button:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .filtros {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .filtro {
      padding: 7px 12px;
      border: 1px solid var(--border);
      border-radius: 20px;
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 12px var(--font);
      cursor: pointer;
    }
    .filtro[aria-pressed='true'] {
      border-width: 0;
      background: var(--ink);
      color: var(--on-ink);
    }
    ul {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .conversa {
      display: block;
      width: 100%;
      padding: 12px;
      border: 1px solid transparent;
      border-radius: 12px;
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
      text-align: left;
      cursor: pointer;
    }
    .conversa[aria-current='true'] {
      border-color: var(--accent);
      background: color-mix(in srgb, var(--accent) 10%, var(--surface));
    }
    .topo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .previa {
      display: block;
      margin-top: 4px;
      overflow: hidden;
      color: var(--muted);
      font-size: 13px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .vazio {
      margin: 8px 0;
      color: var(--muted);
      font-size: 13px;
    }
    .mais {
      min-height: 36px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 12px var(--font);
      cursor: pointer;
    }
  `,
  template: `
    <input
      type="search"
      aria-label="Buscar aluno"
      placeholder="Buscar aluno"
      autocomplete="off"
      enterkeyhint="search"
      [value]="busca()"
      (input)="digitar($event)"
    />
    <div class="filtros" role="group" aria-label="Filtrar conversas">
      @for (opcao of opcoes(); track opcao.valor) {
        <button
          type="button"
          class="filtro"
          [attr.aria-pressed]="opcao.valor === filtro()"
          (click)="filtrar.emit(opcao.valor)"
        >
          {{ opcao.rotulo }}
        </button>
      }
    </div>
    @if (conversas().length === 0) {
      <p class="vazio" role="status">Nenhuma conversa neste filtro.</p>
    } @else {
      <ul>
        @for (conversa of conversas(); track conversa.alunoId) {
          <li>
            <button
              type="button"
              class="conversa"
              [attr.aria-current]="conversa.alunoId === selecionado() ? 'true' : null"
              (click)="escolher.emit(conversa.alunoId)"
            >
              <span class="topo">
                <b>{{ conversa.nome }}</b>
                <ui-badge [variant]="selos[conversa.situacao].tom">
                  {{ selos[conversa.situacao].texto }}
                </ui-badge>
              </span>
              <span class="previa">{{ conversa.previa }}</span>
            </button>
          </li>
        }
      </ul>
    }
    @if (temMais()) {
      <button type="button" class="mais" (click)="mostrarMais.emit()">Mostrar mais</button>
    }
  `,
})
export class ListaDeConversas {
  readonly conversas = input.required<readonly Conversa[]>();
  readonly contadores = input.required<ContadoresDeConversa | null>();
  readonly filtro = input.required<FiltroDeConversa>();
  readonly selecionado = input.required<string | null>();
  readonly busca = input('');
  readonly temMais = input(false);

  readonly buscar = output<string>();
  readonly filtrar = output<FiltroDeConversa>();
  readonly escolher = output<string>();
  readonly mostrarMais = output<void>();

  protected readonly selos = SELOS;

  protected readonly opcoes = computed(() => {
    const contadores = this.contadores();
    const com = (rotulo: string, total: number | undefined): string =>
      total === undefined ? rotulo : `${rotulo} ${total}`;
    return [
      { valor: 'todos' as const, rotulo: 'Todos' },
      { valor: 'em_atraso' as const, rotulo: com('Em atraso', contadores?.em_atraso) },
      { valor: 'a_vencer' as const, rotulo: com('A vencer', contadores?.a_vencer) },
      { valor: 'sem_treinar' as const, rotulo: com('Sem treinar', contadores?.sem_treinar) },
    ];
  });

  protected digitar(evento: Event): void {
    this.buscar.emit((evento.target as HTMLInputElement).value);
  }
}

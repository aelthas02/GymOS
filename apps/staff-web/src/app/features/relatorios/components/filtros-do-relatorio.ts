import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Icon } from '@gymos/ui';
import type { FiltrosDaTela, OpcoesDosRelatorios, RelatorioSalvo } from '../models/relatorios';
import { lerPeriodo, periodoEmTexto } from '../utils/relatorios';
import { ESTILOS_DO_BOTAO } from './estilos-do-relatorio';

/** A coluna de filtros: tipo, período, unidade, plano, forma, agrupamento e os relatórios salvos. */
@Component({
  selector: 'app-filtros-do-relatorio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  styles: `
    ${ESTILOS_DO_BOTAO}
    :host {
      display: flex;
      flex-direction: column;
      gap: 14px;
      box-sizing: border-box;
      padding: 18px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: var(--font-weight-bold);
    }
    fieldset {
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
      margin-bottom: 8px;
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .tipos {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .tipo {
      position: relative;
      box-sizing: border-box;
      padding: 7px 12px;
      border: 1px solid var(--border);
      border-radius: 20px;
      background: var(--surface);
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
      cursor: pointer;
    }
    .tipo input {
      position: absolute;
      opacity: 0;
      pointer-events: none;
    }
    .tipo--ativo {
      border: 0;
      background: var(--ink);
      color: var(--on-ink);
    }
    .tipo:focus-within {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .campo {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .campo label {
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .controle {
      position: relative;
    }
    input[type='text'],
    select {
      box-sizing: border-box;
      width: 100%;
      /* 42 px do protótipo mais as bordas. */
      height: 44px;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
    }
    select {
      display: block;
      padding-right: 34px;
      appearance: none;
      cursor: pointer;
    }
    .controle ui-icon {
      position: absolute;
      top: 50%;
      right: 12px;
      translate: 0 -50%;
      color: var(--muted);
      pointer-events: none;
    }
    input:focus-visible,
    select:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    input[aria-invalid='true'] {
      border-color: var(--badge-late-fg);
    }
    .erro {
      margin: 0;
      font-size: 12px;
      color: var(--badge-late-fg);
    }
    .acoes {
      display: flex;
      gap: 10px;
    }
    .acoes .botao--acento {
      flex: 1;
    }
    .salvos {
      padding-top: 12px;
      border-top: 1px solid var(--divider);
    }
    .salvos h3 {
      margin: 0 0 4px;
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .salvos ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .salvos li {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 0;
    }
    .salvos li .link:first-child {
      text-align: left;
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <h2>Filtros</h2>
    <fieldset>
      <legend>Tipo de relatório</legend>
      <div class="tipos">
        @for (tipo of opcoes().tipos; track tipo.chave) {
          <label class="tipo" [class.tipo--ativo]="tipo.chave === filtros().tipo">
            <input
              type="radio"
              name="tipo-de-relatorio"
              [checked]="tipo.chave === filtros().tipo"
              (change)="alterar.emit({ tipo: tipo.chave })"
            />
            {{ tipo.rotulo }}
          </label>
        }
      </div>
    </fieldset>

    <div class="campo">
      <label for="rel-periodo">Período</label>
      <input
        id="rel-periodo"
        type="text"
        autocomplete="off"
        enterkeyhint="done"
        [value]="periodo()"
        [attr.aria-invalid]="periodoInvalido()"
        [attr.aria-describedby]="periodoInvalido() ? 'rel-periodo-erro' : null"
        (input)="digitarPeriodo($event)"
        (keydown.enter)="aplicarFiltros()"
      />
      @if (periodoInvalido()) {
        <p id="rel-periodo-erro" class="erro" role="alert">
          Use o formato 01/06/2026 a 30/11/2026.
        </p>
      }
    </div>

    <div class="campo">
      <label for="rel-unidade">Unidade</label>
      <div class="controle">
        <select id="rel-unidade" (change)="escolher('unidadeId', $event)">
          @if (opcoes().unidades.length !== 1) {
            <option value="" [selected]="!filtros().unidadeId">Todas</option>
          }
          @for (unidade of opcoes().unidades; track unidade.id) {
            <option [value]="unidade.id" [selected]="unidade.id === filtros().unidadeId">
              {{ unidade.nome }}
            </option>
          }
        </select>
        <ui-icon name="chevron-down" [size]="16" />
      </div>
    </div>

    <div class="campo">
      <label for="rel-plano">Plano</label>
      <div class="controle">
        <select id="rel-plano" (change)="escolher('planoId', $event)">
          <option value="" [selected]="!filtros().planoId">Todos</option>
          @for (plano of opcoes().planos; track plano.id) {
            <option [value]="plano.id" [selected]="plano.id === filtros().planoId">
              {{ plano.nome }}
            </option>
          }
        </select>
        <ui-icon name="chevron-down" [size]="16" />
      </div>
    </div>

    <div class="campo">
      <label for="rel-forma">Forma de pagamento</label>
      <div class="controle">
        <select id="rel-forma" (change)="escolher('forma', $event)">
          <option value="" [selected]="!filtros().forma">Todas</option>
          @for (forma of opcoes().formas; track forma.chave) {
            <option [value]="forma.chave" [selected]="forma.chave === filtros().forma">
              {{ forma.rotulo }}
            </option>
          }
        </select>
        <ui-icon name="chevron-down" [size]="16" />
      </div>
    </div>

    <div class="campo">
      <label for="rel-agrupar">Agrupar por</label>
      <div class="controle">
        <select id="rel-agrupar" (change)="escolher('agrupar', $event)">
          @for (item of opcoes().agrupamentos; track item.chave) {
            <option [value]="item.chave" [selected]="item.chave === filtros().agrupar">
              {{ item.rotulo }}
            </option>
          }
        </select>
        <ui-icon name="chevron-down" [size]="16" />
      </div>
    </div>

    <div class="acoes">
      <button type="button" class="botao botao--alto botao--acento" (click)="aplicarFiltros()">
        Aplicar
      </button>
      <button type="button" class="botao botao--alto" (click)="limparFiltros()">Limpar</button>
    </div>

    @if (salvos().length > 0) {
      <div class="salvos">
        <h3>Relatórios salvos</h3>
        <ul>
          @for (salvo of salvos(); track salvo.id) {
            <li>
              <button type="button" class="link" (click)="abrirSalvo.emit(salvo)">
                {{ salvo.nome }}
              </button>
              @if (podeExcluir()) {
                <button
                  type="button"
                  class="link"
                  [attr.aria-label]="'Excluir ' + salvo.nome"
                  (click)="excluirSalvo.emit(salvo)"
                >
                  Excluir
                </button>
              }
            </li>
          }
        </ul>
      </div>
    }
  `,
})
export class FiltrosDoRelatorio {
  readonly opcoes = input.required<OpcoesDosRelatorios>();
  readonly filtros = input.required<FiltrosDaTela>();
  readonly salvos = input<readonly RelatorioSalvo[]>([]);
  readonly podeExcluir = input(false);

  readonly alterar = output<Partial<FiltrosDaTela>>();
  readonly aplicar = output<void>();
  readonly limpar = output<void>();
  readonly abrirSalvo = output<RelatorioSalvo>();
  readonly excluirSalvo = output<RelatorioSalvo>();

  /** O texto do campo; só vira filtro quando são duas datas válidas. */
  protected readonly periodo = signal('');
  protected readonly periodoInvalido = signal(false);

  constructor() {
    effect(() => {
      const { de, ate } = this.filtros();
      const texto = periodoEmTexto(de, ate);
      untracked(() => {
        // Não reescreve o que a pessoa está digitando quando as datas são as mesmas.
        const lido = lerPeriodo(this.periodo());
        if (!lido || lido.de !== de || lido.ate !== ate) {
          this.periodo.set(texto);
          this.periodoInvalido.set(false);
        }
      });
    });
  }

  protected digitarPeriodo(evento: Event): void {
    const texto = (evento.target as HTMLInputElement).value;
    this.periodo.set(texto);
    const lido = lerPeriodo(texto);
    if (lido) {
      this.periodoInvalido.set(false);
      this.alterar.emit(lido);
    }
  }

  protected escolher(campo: 'unidadeId' | 'planoId' | 'forma' | 'agrupar', evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.alterar.emit({ [campo]: valor || undefined } as Partial<FiltrosDaTela>);
  }

  protected aplicarFiltros(): void {
    if (!lerPeriodo(this.periodo())) {
      this.periodoInvalido.set(true);
      return;
    }
    this.aplicar.emit();
  }

  protected limparFiltros(): void {
    this.periodo.set('');
    this.limpar.emit();
  }
}

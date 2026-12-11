import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '@gymos/ui';

/**
 * Cartão que leva às configurações de um módulo extra, que moram na própria área do módulo
 * (`/aulas/configuracoes` etc.). As opções listadas entram na busca de Configurações.
 */
@Component({
  selector: 'app-atalho-de-configuracao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  styles: `
    :host {
      display: flex;
      min-width: 0;
    }
    a {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 10px;
      padding: var(--card-padding);
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
      color: var(--ink);
      text-decoration: none;
    }
    a:hover {
      border-color: var(--ink);
    }
    a:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
    }
    h3 {
      margin: 0;
      font-size: 16px;
      font-weight: var(--font-weight-bold);
    }
    p {
      margin: 3px 0 0;
      color: var(--muted);
      font-size: 13px;
    }
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      padding: 3px 10px;
      border-radius: var(--radius-pill);
      background: var(--badge-off-bg);
      font-size: 12px;
    }
  `,
  template: `
    <a [routerLink]="link()">
      <header>
        <div>
          <h3>{{ titulo() }}</h3>
          <p>{{ subtitulo() }}</p>
        </div>
        <ui-icon name="chevron-right" [size]="18" />
      </header>
      <ul aria-label="Opções">
        @for (opcao of opcoes(); track opcao) {
          <li data-opcao>{{ opcao }}</li>
        }
      </ul>
    </a>
  `,
})
export class AtalhoDeConfiguracao {
  readonly titulo = input.required<string>();
  readonly subtitulo = input.required<string>();
  readonly link = input.required<string>();
  readonly opcoes = input<readonly string[]>([]);
}

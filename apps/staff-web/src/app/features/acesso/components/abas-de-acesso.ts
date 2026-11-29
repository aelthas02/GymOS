import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

const ABAS = [
  { id: 'ao-vivo', rotulo: 'Acessos ao vivo' },
  { id: 'historico', rotulo: 'Histórico de frequência' },
  { id: 'catraca', rotulo: 'Catraca e dispositivos' },
] as const;

export type AbaDeAcesso = (typeof ABAS)[number]['id'];

/** As três abas de "Acesso e frequência". */
@Component({
  selector: 'app-abas-de-acesso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  styles: `
    :host {
      display: block;
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      border-bottom: 1px solid var(--border);
    }
    a {
      padding: 10px 16px;
      color: var(--muted);
      font-size: 14px;
      text-decoration: none;
      white-space: nowrap;
    }
    a[aria-current='page'] {
      margin-bottom: -1px;
      border-bottom: 3px solid var(--accent);
      color: var(--ink);
      font-weight: var(--font-weight-bold);
    }
    a:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: -2px;
    }
  `,
  template: `
    <nav aria-label="Seções de acesso e frequência" data-tutorial="abas">
      @for (aba of abas; track aba.id) {
        <a
          [routerLink]="['/acesso', aba.id]"
          [attr.aria-current]="ativa() === aba.id ? 'page' : null"
        >
          {{ aba.rotulo }}
        </a>
      }
    </nav>
  `,
})
export class AbasDeAcesso {
  readonly ativa = input.required<AbaDeAcesso>();
  protected readonly abas = ABAS;
}

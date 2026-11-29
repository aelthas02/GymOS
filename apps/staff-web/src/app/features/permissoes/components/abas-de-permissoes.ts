import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Abas "Tipos de acesso" e "Log de atividades", que as duas telas de `/permissoes` repetem. */
@Component({
  selector: 'app-abas-de-permissoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  styles: `
    :host {
      display: block;
    }
    nav {
      display: flex;
      gap: 6px;
      border-bottom: 1px solid var(--border);
    }
    a {
      padding: 10px 16px;
      color: var(--muted);
      font-size: 14px;
      text-decoration: none;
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
    <nav aria-label="Seções de permissões" data-tutorial="abas">
      <a routerLink="/permissoes" [attr.aria-current]="ativa() === 'tipos' ? 'page' : null">
        Tipos de acesso
      </a>
      <a routerLink="/permissoes/log" [attr.aria-current]="ativa() === 'log' ? 'page' : null">
        Log de atividades
      </a>
    </nav>
  `,
})
export class AbasDePermissoes {
  readonly ativa = input.required<'tipos' | 'log'>();
}

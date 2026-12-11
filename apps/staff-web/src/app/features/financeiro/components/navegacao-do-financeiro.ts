import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { type TabItem, Tabs } from '@gymos/ui';
import { filter, map } from 'rxjs';
import { GRUPOS_DO_FINANCEIRO } from '../utils/financeiro';

/** Caminho sem query string nem fragmento. */
const caminho = (url: string): string => url.split(/[?#]/)[0] ?? url;

/** `link` cobre `atual`: é ele mesmo ou um ancestral dele. */
const cobre = (link: string, atual: string): boolean =>
  atual === link || atual.startsWith(`${link}/`);

/**
 * Navegação do Financeiro em dois níveis: os grupos (Receber, Pagar, Caixa, Análises) como abas e,
 * embaixo, as telas do grupo da rota atual como subnavegação em pílulas.
 */
@Component({
  selector: 'app-navegacao-do-financeiro',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tabs, RouterLink],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .subnav {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .subnav a {
      padding: 7px 14px;
      border: 1px solid var(--border);
      border-radius: var(--radius-pill);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 13px var(--font);
      text-decoration: none;
      white-space: nowrap;
    }
    .subnav a[aria-current='page'] {
      border-color: var(--ink);
      background: var(--ink);
      color: var(--on-ink);
    }
    .subnav a:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
  `,
  template: `
    <ui-tabs [items]="grupos" [exact]="false" label="Áreas do financeiro" />
    @if (grupo(); as atual) {
      <nav class="subnav" [attr.aria-label]="'Telas de ' + atual.label">
        @for (aba of atual.abas; track aba.link) {
          <a
            [routerLink]="aba.link"
            [attr.aria-current]="aba.link === abaAtiva()?.link ? 'page' : null"
            >{{ aba.label }}</a
          >
        }
      </nav>
    }
  `,
})
export class NavegacaoDoFinanceiro {
  private readonly router = inject(Router);

  protected readonly grupos: readonly TabItem[] = GRUPOS_DO_FINANCEIRO.map(({ label, link }) => ({
    label,
    link,
  }));

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((evento) => evento instanceof NavigationEnd),
      map(() => caminho(this.router.url)),
    ),
    { initialValue: caminho(this.router.url) },
  );

  protected readonly grupo = computed(() =>
    GRUPOS_DO_FINANCEIRO.find((grupo) => cobre(grupo.link, this.url())),
  );

  /** A tela mais específica que cobre a rota (Emitir nota fica em Notas fiscais). */
  protected readonly abaAtiva = computed(() =>
    (this.grupo()?.abas ?? [])
      .filter((aba) => cobre(aba.link, this.url()))
      .reduce<TabItem | undefined>(
        (melhor, aba) => (!melhor || aba.link.length > melhor.link.length ? aba : melhor),
        undefined,
      ),
  );
}

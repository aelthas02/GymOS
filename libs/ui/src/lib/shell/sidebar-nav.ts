import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../icon/icon';
import { injectIsActive } from '../router/active-link';

export interface NavItem {
  readonly label: string;
  readonly link: string;
  /** Ícone mostrado no menu recolhido (tablet). */
  readonly icon: string;
  /** `true`: ativo só na rota exata (o Início). Padrão: também nas rotas filhas. */
  readonly exact?: boolean;
  /** `false` esconde o item. Quem monta a lista resolve as flags e as permissões. */
  readonly visible?: boolean;
}

export interface NavSection {
  readonly title?: string;
  readonly items: readonly NavItem[];
}

/**
 * Menu lateral escuro do painel. Recebe a lista pronta (já filtrada por flags e permissões, ou com
 * `visible: false`) e não consulta flag nenhuma. Recolhido, mostra só os ícones.
 */
@Component({
  selector: 'ui-sidebar-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  styles: `
    :host {
      display: block;
      height: 100%;
    }
    .ui-nav {
      display: flex;
      flex-direction: column;
      gap: 4px;
      width: var(--sidebar-width);
      height: 100%;
      padding: 24px 16px;
      background: var(--nav-bg);
      color: var(--nav-fg);
    }
    .ui-nav--collapsed {
      width: 72px;
      padding-inline: 12px;
      align-items: center;
    }
    .ui-nav__brand {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 8px 18px;
      font-size: 18px;
      font-weight: var(--font-weight-bold);
      color: var(--nav-strong);
    }
    .ui-nav__logo {
      flex: none;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: var(--accent);
    }
    .ui-nav__link {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 11px 12px;
      border-radius: var(--radius-control);
      color: inherit;
      font-size: 14px;
      text-decoration: none;
    }
    .ui-nav--collapsed .ui-nav__link {
      justify-content: center;
      width: 44px;
      min-height: 44px;
      padding: 0;
    }
    .ui-nav__link--active {
      background: var(--accent);
      color: var(--accent-contrast);
      font-weight: var(--font-weight-semibold);
    }
    .ui-nav__link:hover:not(.ui-nav__link--active),
    .ui-nav__ferramenta:hover {
      background: var(--nav-card-bg);
      color: var(--nav-strong);
    }
    .ui-nav__link:focus-visible,
    .ui-nav__ferramenta:focus-visible {
      outline: 2px solid var(--nav-strong);
      outline-offset: 2px;
    }
    .ui-nav__ferramenta {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      min-height: 40px;
      padding: 0 12px;
      border: 1px solid var(--nav-card-bg);
      border-radius: var(--radius-control);
      background: none;
      color: var(--nav-muted);
      font: var(--font-weight-regular) 14px var(--font);
      text-align: left;
      cursor: pointer;
    }
    .ui-nav__busca {
      margin-bottom: 10px;
    }
    .ui-nav__ferramenta span {
      flex: 1;
    }
    .ui-nav__ferramenta kbd {
      padding: 1px 6px;
      border: 1px solid var(--nav-card-bg);
      border-radius: 6px;
      background: var(--nav-card-bg);
      color: var(--nav-card-fg);
      font: var(--font-weight-medium) 11px var(--font);
    }
    .ui-nav--collapsed .ui-nav__ferramenta {
      justify-content: center;
      width: 44px;
      min-height: 44px;
      padding: 0;
    }
    .ui-nav__tema {
      margin-top: auto;
      border-color: transparent;
    }
    .ui-nav__tema + .ui-nav__help {
      margin-top: 8px;
    }
    .ui-nav__section {
      margin: 14px 12px 6px;
      font-size: 11px;
      letter-spacing: 1.2px;
      text-transform: uppercase;
      color: var(--nav-muted);
    }
    .ui-nav__divider {
      width: 28px;
      margin: 10px 0;
      border-top: 1px solid var(--nav-card-bg);
    }
    .ui-nav__help {
      margin-top: auto;
      padding: 14px 12px;
      border-radius: 12px;
      background: var(--nav-card-bg);
      color: var(--nav-card-fg);
      font-size: 13px;
      line-height: 1.4;
    }
    .ui-nav__help b {
      color: var(--nav-strong);
    }
  `,
  template: `
    <nav class="ui-nav" [class.ui-nav--collapsed]="collapsed()" aria-label="Menu principal">
      <div class="ui-nav__brand">
        <span class="ui-nav__logo" aria-hidden="true"></span>
        <span [class.ui-sr-only]="collapsed()">{{ brand() }}</span>
      </div>

      @if (searchLabel()) {
        <button
          type="button"
          class="ui-nav__ferramenta ui-nav__busca"
          aria-haspopup="dialog"
          [attr.aria-keyshortcuts]="searchKeys() || null"
          [attr.title]="collapsed() ? searchLabel() : null"
          (click)="searchClick.emit()"
        >
          <ui-icon name="search" [size]="18" />
          <span [class.ui-sr-only]="collapsed()">{{ searchLabel() }}</span>
          @if (searchShortcut() && !collapsed()) {
            <kbd aria-hidden="true">{{ searchShortcut() }}</kbd>
          }
        </button>
      }

      @for (grupo of grupos(); track $index) {
        @if (grupo.title) {
          @if (collapsed()) {
            <div class="ui-nav__divider" aria-hidden="true"></div>
          } @else {
            <div class="ui-nav__section">{{ grupo.title }}</div>
          }
        }
        @for (item of grupo.itens; track item.link) {
          <a
            class="ui-nav__link"
            [class.ui-nav__link--active]="item.ativo"
            [routerLink]="item.link"
            [attr.aria-current]="item.ativo ? 'page' : null"
            [attr.title]="collapsed() ? item.label : null"
            (click)="navigate.emit()"
          >
            @if (collapsed()) {
              <ui-icon [name]="item.icon" [size]="20" />
            }
            <span [class.ui-sr-only]="collapsed()">{{ item.label }}</span>
          </a>
        }
      }

      @if (darkMode() !== null) {
        <button
          type="button"
          class="ui-nav__ferramenta ui-nav__tema"
          [attr.aria-pressed]="darkMode()"
          [attr.title]="collapsed() ? 'Modo escuro' : null"
          (click)="themeToggle.emit()"
        >
          <ui-icon [name]="darkMode() ? 'sol' : 'lua'" [size]="18" />
          <span [class.ui-sr-only]="collapsed()">Modo escuro</span>
        </button>
      }

      @if (!collapsed()) {
        <div class="ui-nav__help">
          <b>{{ helpTitle() }}</b><br />{{ helpText() }}
        </div>
      }
    </nav>
  `,
})
export class SidebarNav {
  readonly sections = input.required<readonly NavSection[]>();
  readonly collapsed = input(false);
  readonly brand = input('GymOS');
  readonly helpTitle = input('Precisa de ajuda?');
  readonly helpText = input('Toque em "?" em qualquer tela para ver um mini tutorial.');
  /** Um item foi escolhido (a gaveta do mobile fecha por aqui). */
  readonly navigate = output<void>();
  /** Texto do botão de busca no topo do menu; vazio esconde o botão. */
  readonly searchLabel = input('');
  /** Atalho mostrado ao lado da busca (`Ctrl K`). */
  readonly searchShortcut = input('');
  /** Atalho no formato de `aria-keyshortcuts` (`Control+K`). */
  readonly searchKeys = input('');
  readonly searchClick = output<void>();
  /** Estado do modo escuro; `null` esconde o botão de alternar. */
  readonly darkMode = input<boolean | null>(null);
  readonly themeToggle = output<void>();

  private readonly ehAtivo = injectIsActive();

  protected readonly grupos = computed(() =>
    this.sections()
      .map((secao) => ({
        title: secao.title,
        itens: secao.items
          .filter((item) => item.visible !== false)
          .map((item) => ({ ...item, ativo: this.ehAtivo(item.link, item.exact ?? false) })),
      }))
      .filter((grupo) => grupo.itens.length > 0),
  );
}

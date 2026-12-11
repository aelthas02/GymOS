import { BreakpointObserver } from '@angular/cdk/layout';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { mediaQueries } from '../../../styles/breakpoints';
import { IconButton } from '../icon-button/icon-button';
import { SidebarNav, type NavSection } from './sidebar-nav';

export type ShellMode = 'desktop' | 'tablet' | 'mobile';

/**
 * Moldura do painel: menu lateral completo no desktop, recolhido em ícones no tablet e numa gaveta
 * no mobile. O conteúdo da tela entra no `<main>`.
 */
@Component({
  selector: 'ui-app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SidebarNav, IconButton],
  styles: `
    :host {
      display: flex;
      min-height: 100vh;
      min-height: 100dvh;
      background: var(--page);
      color: var(--ink);
    }
    :host(.ui-shell--mobile) {
      flex-direction: column;
    }
    .ui-shell__side {
      position: sticky;
      top: 0;
      flex: none;
      align-self: flex-start;
      height: 100vh;
      height: 100dvh;
    }
    .ui-shell__topbar {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 12px;
      background: var(--nav-bg);
      color: var(--nav-strong);
      font-size: 18px;
      font-weight: var(--font-weight-bold);
    }
    main {
      display: flex;
      flex: 999 1 560px;
      flex-direction: column;
      gap: 22px;
      min-width: 0;
      padding: 24px var(--page-padding) var(--page-padding);
    }
    main:focus {
      outline: none;
    }
    :host(.ui-shell--mobile) main {
      padding: 16px;
    }
    .ui-shell__topbar {
      position: sticky;
      top: 0;
      z-index: 100;
    }
    .ui-shell__fundo {
      position: fixed;
      inset: 0;
      z-index: 200;
      background: color-mix(in srgb, var(--scrim) 45%, transparent);
      animation: ui-shell-fundo 160ms ease-out;
    }
    .ui-shell__gaveta {
      position: fixed;
      top: 0;
      bottom: 0;
      left: 0;
      z-index: 201;
      width: min(300px, 85vw);
      display: flex;
      flex-direction: column;
      box-shadow: 0 0 32px color-mix(in srgb, var(--scrim) 35%, transparent);
      animation: ui-shell-gaveta 200ms ease-out;
    }
    .ui-shell__gaveta ui-sidebar-nav {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
    }
    .ui-shell__fechar {
      position: absolute;
      top: 8px;
      right: 8px;
      z-index: 1;
      color: var(--nav-strong);
    }
    .ui-shell__topbar-marca {
      flex: 1;
      min-width: 0;
    }
    @keyframes ui-shell-fundo {
      from {
        opacity: 0;
      }
    }
    @keyframes ui-shell-gaveta {
      from {
        transform: translateX(-100%);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .ui-shell__fundo,
      .ui-shell__gaveta {
        animation: none;
      }
    }
    .ui-shell__skip {
      position: absolute;
      top: 8px;
      left: 8px;
      z-index: 300;
      padding: 10px 16px;
      border: 0;
      border-radius: var(--radius-control);
      background: var(--ink);
      color: var(--on-ink);
      font: var(--font-weight-semibold) 14px var(--font);
      clip-path: inset(50%);
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
    .ui-shell__skip:focus {
      clip-path: none;
      width: auto;
      height: auto;
    }
  `,
  host: {
    '[class.ui-shell--mobile]': 'modo() === "mobile"',
  },
  template: `
    <button type="button" class="ui-shell__skip" (click)="irParaOConteudo()">
      Ir para o conteúdo
    </button>

    @if (modo() === 'mobile') {
      <div class="ui-shell__topbar">
        <ui-icon-button icon="menu" label="Abrir menu" (click)="menuAberto.set(true)" />
        <span class="ui-shell__topbar-marca">{{ brand() }}</span>
        @if (searchLabel()) {
          <ui-icon-button icon="search" [label]="searchLabel()" (click)="searchClick.emit()" />
        }
        @if (darkMode() !== null) {
          <ui-icon-button
            [icon]="darkMode() ? 'sol' : 'lua'"
            [label]="darkMode() ? 'Usar o modo claro' : 'Usar o modo escuro'"
            (click)="themeToggle.emit()"
          />
        }
      </div>
      @if (menuAberto()) {
        <!-- Gaveta própria: só o menu escuro, sem o painel branco do modal, sobre um fundo escurecido. -->
        <div
          class="ui-shell__fundo"
          aria-hidden="true"
          tabindex="-1"
          (click)="menuAberto.set(false)"
          (keydown.escape)="menuAberto.set(false)"
        ></div>
        <nav
          #gaveta
          class="ui-shell__gaveta"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          tabindex="-1"
          (keydown.escape)="menuAberto.set(false)"
        >
          <ui-icon-button
            class="ui-shell__fechar"
            icon="close"
            label="Fechar menu"
            (click)="menuAberto.set(false)"
          />
          <ui-sidebar-nav
            [sections]="sections()"
            [brand]="brand()"
            (navigate)="menuAberto.set(false)"
          />
        </nav>
      }
    } @else {
      <div class="ui-shell__side">
        <ui-sidebar-nav
          [sections]="sections()"
          [brand]="brand()"
          [collapsed]="modo() === 'tablet'"
          [searchLabel]="searchLabel()"
          [searchShortcut]="searchShortcut()"
          [searchKeys]="searchKeys()"
          [darkMode]="darkMode()"
          (searchClick)="searchClick.emit()"
          (themeToggle)="themeToggle.emit()"
        />
      </div>
    }

    <main #conteudo tabindex="-1"><ng-content /></main>
  `,
})
export class AppShell {
  readonly sections = input.required<readonly NavSection[]>();
  readonly brand = input('GymOS');
  /** Botão de busca no menu e na barra do mobile; vazio esconde. */
  readonly searchLabel = input('');
  /** Atalho mostrado ao lado da busca (`Ctrl K`) e no formato de `aria-keyshortcuts`. */
  readonly searchShortcut = input('');
  readonly searchKeys = input('');
  readonly searchClick = output<void>();
  /** Estado do modo escuro; `null` esconde o botão de alternar. */
  readonly darkMode = input<boolean | null>(null);
  readonly themeToggle = output<void>();

  protected readonly menuAberto = signal(false);
  protected readonly modo = toSignal(
    inject(BreakpointObserver)
      .observe([mediaQueries.mobile, mediaQueries.tablet])
      .pipe(
        map((estado): ShellMode => {
          if (estado.breakpoints[mediaQueries.mobile]) return 'mobile';
          return estado.breakpoints[mediaQueries.tablet] ? 'tablet' : 'desktop';
        }),
      ),
    { initialValue: 'desktop' as ShellMode },
  );

  private readonly conteudo = viewChild.required<ElementRef<HTMLElement>>('conteudo');
  private readonly gaveta = viewChild<ElementRef<HTMLElement>>('gaveta');

  constructor() {
    // A gaveta só existe no mobile: ao sair dele, ela volta fechada.
    effect(() => {
      if (this.modo() !== 'mobile') this.menuAberto.set(false);
    });
    // Ao abrir, o foco vai para a gaveta (teclado e leitor de tela entram no menu).
    effect(() => {
      this.gaveta()?.nativeElement.focus();
    });
  }

  protected irParaOConteudo(): void {
    this.conteudo().nativeElement.focus();
  }
}

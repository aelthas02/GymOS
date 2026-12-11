import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FEATURE_FLAGS, PERMISSION_CHECKER } from '@gymos/shared-forms';
import { AppShell, ThemeService } from '@gymos/ui';
import { PaletaDeComandos } from '../busca/paleta-de-comandos';
import { AuthStore } from '../sessao/auth.store';
import { montarMenu } from './menu';

/**
 * Moldura do painel: menu lateral filtrado pelo perfil e a tela da rota no conteúdo. Ctrl+K (ou
 * Cmd+K) e o botão "Buscar" do menu abrem a busca global, carregada só quando é pedida.
 */
@Component({
  selector: 'app-shell-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppShell, RouterOutlet, PaletaDeComandos],
  host: {
    '(document:keydown)': 'atalho($event)',
  },
  // O <router-outlet> é só a âncora da tela; sem isto o gap do <main> abre um vazio acima dela.
  styles: `
    router-outlet {
      display: none;
    }
  `,
  template: `
    <ui-app-shell
      [sections]="secoes()"
      searchLabel="Buscar"
      [searchShortcut]="rotuloDoAtalho"
      searchKeys="Control+K Meta+K"
      [darkMode]="tema.dark()"
      (searchClick)="abrirBusca()"
      (themeToggle)="tema.toggleDark()"
      ><router-outlet
    /></ui-app-shell>
    @defer (when buscaPedida(); prefetch on idle) {
      <app-paleta-de-comandos [(aberta)]="buscaAberta" />
    }
  `,
})
export class ShellPage implements OnInit {
  private readonly auth = inject(AuthStore);
  private readonly permissoes = inject(PERMISSION_CHECKER);
  private readonly flags = inject(FEATURE_FLAGS);
  protected readonly tema = inject(ThemeService);
  /** Login único: "Trocar de academia" só com acesso ao painel em 2+ academias. */
  private readonly temOutrasAcademias = signal(false);

  /** A paleta só é carregada depois do primeiro pedido (o chunk já vem no ócio do navegador). */
  protected readonly buscaPedida = signal(false);
  protected readonly buscaAberta = signal(false);
  protected readonly rotuloDoAtalho = /Mac|iPhone|iPad/.test(
    inject(DOCUMENT).defaultView?.navigator.userAgent ?? '',
  )
    ? '⌘ K'
    : 'Ctrl K';

  protected readonly secoes = computed(() => {
    this.auth.perfil();
    return montarMenu(
      (permissao) => this.permissoes.pode(permissao),
      (modulo) => this.flags.ativa(modulo),
      this.temOutrasAcademias(),
    );
  });

  ngOnInit(): void {
    this.auth.academias().subscribe({
      next: ({ academias }) => this.temOutrasAcademias.set(academias.length > 1),
      error: () => this.temOutrasAcademias.set(false),
    });
  }

  protected abrirBusca(): void {
    this.buscaPedida.set(true);
    this.buscaAberta.set(true);
  }

  protected atalho(evento: KeyboardEvent): void {
    if ((evento.ctrlKey || evento.metaKey) && !evento.altKey && evento.key.toLowerCase() === 'k') {
      evento.preventDefault();
      if (this.buscaAberta()) {
        this.buscaAberta.set(false);
      } else {
        this.abrirBusca();
      }
    }
  }
}

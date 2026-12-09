import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FEATURE_FLAGS, PERMISSION_CHECKER } from '@gymos/shared-forms';
import { AppShell } from '@gymos/ui';
import { AuthStore } from '../sessao/auth.store';
import { montarMenu } from './menu';

/** Moldura do painel: menu lateral filtrado pelo perfil e a tela da rota no conteúdo. */
@Component({
  selector: 'app-shell-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppShell, RouterOutlet],
  // O <router-outlet> é só a âncora da tela; sem isto o gap do <main> abre um vazio acima dela.
  styles: `
    router-outlet {
      display: none;
    }
  `,
  template: `<ui-app-shell [sections]="secoes()"><router-outlet /></ui-app-shell>`,
})
export class ShellPage implements OnInit {
  private readonly auth = inject(AuthStore);
  private readonly permissoes = inject(PERMISSION_CHECKER);
  private readonly flags = inject(FEATURE_FLAGS);
  /** Login único: "Trocar de academia" só com acesso ao painel em 2+ academias. */
  private readonly temOutrasAcademias = signal(false);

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
}

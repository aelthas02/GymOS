import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FeatureFlag } from '@gymos/shared-forms';
import { Button, Card, PageHeader } from '@gymos/ui';
import { AuthStore } from '../../../core/sessao/auth.store';

/**
 * "Mais" provisório: leva às páginas internas e tem a saída, que o app já precisa. O T34 faz a tela
 * de `AlunoMais.html`.
 */
@Component({
  selector: 'app-mais-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FeatureFlag, Button, Card, PageHeader],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding: 28px 20px;
    }
    a {
      display: flex;
      align-items: center;
      min-height: 48px;
      color: var(--ink);
      font-size: 15px;
      font-weight: var(--font-weight-semibold);
      text-decoration: none;
    }
    a + a {
      border-top: 1px solid var(--divider);
    }
  `,
  template: `
    <ui-page-header heading="Mais" [help]="false" />
    <ui-card [compact]="true">
      <nav aria-label="Outras telas">
        <a routerLink="/avisos">Avisos</a>
        <a routerLink="/plano">Meu plano</a>
        <a routerLink="/desempenho">Desempenho</a>
        <a *appFeatureFlag="'saude'" routerLink="/saude">Saúde</a>
      </nav>
    </ui-card>
    <ui-button variant="outline" size="xl" [block]="true" [loading]="saindo()" (click)="sair()">
      Sair
    </ui-button>
  `,
})
export class MaisPage {
  private readonly auth = inject(AuthStore);
  protected readonly saindo = signal(false);

  protected sair(): void {
    this.saindo.set(true);
    this.auth.sair();
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { type ConfiguracaoDeTutorial, Modal, TutorialOverlay } from '@gymos/ui';
import { MarcaDaAcademia } from '../../../core/componentes/marca-da-academia';
import { TenantStore } from '../../../core/tenant/tenant.store';

/**
 * Moldura das telas de entrada (`AlunoLogin.html`): "?" no topo, marca da academia, título, o
 * formulário no meio e o rodapé (slot `[rodape]`).
 */
@Component({
  selector: 'app-layout-de-entrada',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal, TutorialOverlay, MarcaDaAcademia],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      /* Com o teclado aberto, sobra espaço para o último campo subir até o meio. */
      padding-bottom: var(--teclado-altura, 0px);
      background: var(--page);
      color: var(--ink);
    }
    header,
    main {
      width: 100%;
      max-width: 440px;
      margin: 0 auto;
    }
    header {
      display: flex;
      justify-content: flex-end;
      padding: max(16px, var(--safe-top) + 8px) 16px 0;
    }
    .ajuda {
      width: 44px;
      height: 44px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 16px var(--font);
      cursor: pointer;
    }
    .ajuda:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    main {
      flex: 1 0 auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding: 0 16px max(24px, var(--safe-bottom) + 12px);
    }
    .centro {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 16px;
      padding: 24px 8px 0;
    }
    app-marca {
      --marca-tamanho: 64px;
    }
    h1 {
      margin: 0;
      font-size: 32px;
      line-height: 40px;
      font-weight: var(--font-weight-bold);
      letter-spacing: -0.02em;
    }
    .texto {
      margin: 8px 0 0;
      color: var(--muted);
      font-size: 16px;
      line-height: 24px;
    }
    .rodape {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    .rodape:empty {
      display: none;
    }
    .ajuda-texto {
      margin: 0 0 12px;
      font-size: 14px;
      line-height: 1.5;
    }
    /* Tablet e desktop: a coluna do celular vira um cartão no meio da tela. */
    @media (min-width: 700px) {
      header {
        flex: none;
        max-width: none;
        padding-right: 32px;
      }
      main {
        flex: none;
        max-width: 480px;
        margin: auto;
        padding: 32px;
        border: 1px solid var(--border);
        border-radius: 24px;
      }
      .centro {
        flex: none;
        padding: 0;
      }
    }
  `,
  template: `
    <header>
      <button
        type="button"
        class="ajuda"
        aria-label="Ajuda"
        (click)="tutorial() ? explicando.set(true) : ajudaAberta.set(true)"
      >
        ?
      </button>
    </header>
    <main>
      <div class="centro">
        <app-marca />
        <div>
          <h1>{{ heading() ?? nomeDaAcademia() }}</h1>
          <p class="texto">{{ texto() }}</p>
        </div>
        <ng-content />
      </div>
      <div class="rodape"><ng-content select="[rodape]" /></div>
    </main>
    @if (tutorial(); as passos) {
      <ui-tutorial-overlay [config]="passos" [(open)]="explicando" />
    }
    <ui-modal heading="Como entrar" [(open)]="ajudaAberta">
      <p class="ajuda-texto">
        Use o seu CPF (com ou sem pontos) ou o e-mail do cadastro e a sua senha.
      </p>
      <p class="ajuda-texto">
        Primeiro acesso: peça o código na recepção, toque em "Tenho um código" e crie a senha.
      </p>
    </ui-modal>
  `,
})
export class LayoutDeEntrada {
  /** Sem título, o nome da academia (a tela Entrar). */
  readonly heading = input<string>();
  readonly texto = input.required<string>();
  /** Com tutorial, o "?" aponta os campos; sem ele, abre o texto de como entrar. */
  readonly tutorial = input<ConfiguracaoDeTutorial>();

  private readonly tenant = inject(TenantStore);
  /** Sem academia no endereço (login único), a marca GymOS neutra. */
  protected readonly nomeDaAcademia = computed(() => this.tenant.identidade()?.nome ?? 'GymOS');
  protected readonly ajudaAberta = signal(false);
  protected readonly explicando = signal(false);
}

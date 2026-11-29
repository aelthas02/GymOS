import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '@gymos/ui';

/** Fundo, marca "GymOS" e o "?" das telas de Primeiros passos, fora do shell do painel. */
@Component({
  selector: 'app-pagina-do-assistente',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: var(--page);
      color: var(--ink);
    }
    main {
      position: relative;
      box-sizing: border-box;
      max-width: 1280px;
      padding: 24px 32px calc(32px + var(--teclado-altura, 0px));
      display: flex;
      flex-direction: column;
      gap: 22px;
    }
    .pagina__conteudo {
      display: flex;
      flex-direction: column;
      gap: 22px;
      width: 100%;
      max-width: 1100px;
      margin: 0 auto;
    }
    .pagina__marca {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 18px;
      font-weight: var(--font-weight-bold);
    }
    .pagina__marca span {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: var(--accent);
    }
    .pagina__ajuda {
      position: absolute;
      top: 24px;
      right: 32px;
      z-index: 5;
      width: 44px;
      height: 44px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 15px var(--font);
      cursor: pointer;
    }
    .pagina__ajuda:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    @media (max-width: 600px) {
      main {
        padding: 16px 16px calc(16px + var(--teclado-altura, 0px));
      }
      .pagina__ajuda {
        top: 12px;
        right: 16px;
      }
    }
  `,
  template: `
    <main>
      <button type="button" class="pagina__ajuda" aria-label="Ajuda" (click)="ajudar()">?</button>
      <div class="pagina__conteudo">
        <header class="pagina__marca"><span aria-hidden="true"></span>GymOS</header>
        <ng-content />
      </div>
    </main>
  `,
})
export class PaginaDoAssistente {
  private readonly toast = inject(ToastService);

  protected ajudar(): void {
    this.toast.show({
      message:
        'Cada passo pode ficar para depois com "Pular por agora" e ser feito no menu do painel.',
      tone: 'info',
    });
  }
}

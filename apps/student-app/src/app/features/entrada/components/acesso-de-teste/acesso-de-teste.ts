import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { type PerfilDeTeste, PERFIS, SENHA_DO_SEED } from './perfis';

// TEMPORÁRIO, REMOVER ANTES DA PRODUÇÃO (docs/acesso-de-teste.md).

export interface CredencialDeTeste {
  identificador: string;
  senha: string;
}

/** Alunos do seed em cenários diferentes; um clique entra no app. */
@Component({
  selector: 'app-acesso-de-teste',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      border: 1px dashed var(--muted);
      border-radius: 12px;
    }
    h3 {
      margin: 0;
      font-size: 12px;
      font-weight: var(--font-weight-bold);
      text-transform: uppercase;
      color: var(--muted);
    }
    div {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 8px;
    }
    button {
      min-height: 44px;
      padding: 4px 8px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 13px var(--font);
      cursor: pointer;
    }
    button:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    button:disabled {
      cursor: wait;
      opacity: 0.6;
    }
  `,
  template: `
    <section aria-labelledby="acesso-de-teste-titulo">
      <h3 id="acesso-de-teste-titulo">Acesso de teste</h3>
      <div>
        @for (perfil of perfis; track perfil.identificador) {
          <button type="button" [disabled]="ocupado()" (click)="escolher(perfil)">
            {{ perfil.rotulo }}
          </button>
        }
      </div>
    </section>
  `,
})
export class AcessoDeTeste {
  readonly ocupado = input(false);
  readonly escolhido = output<CredencialDeTeste>();
  protected readonly perfis = PERFIS;

  protected escolher({ identificador }: PerfilDeTeste): void {
    this.escolhido.emit({ identificador, senha: SENHA_DO_SEED });
  }
}

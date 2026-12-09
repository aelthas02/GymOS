import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { type PerfilDeTeste, PERFIS, SENHA_DO_SEED } from './perfis';

// TEMPORÁRIO, REMOVER ANTES DA PRODUÇÃO (docs/acesso-de-teste.md).

export interface CredencialDeTeste {
  identificador: string;
  senha: string;
}

/** Um botão por papel da equipe; um clique entra no painel. */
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
    a {
      display: grid;
      place-items: center;
      min-height: 44px;
      padding: 4px 8px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 13px var(--font);
      text-decoration: none;
    }
    a:focus-visible,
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
        <a [href]="appDoAluno + '?demo=1'">Aluno (app)</a>
        <!-- Login único: o Lucas do seed tem cadastro na Ritmo e na Forja e cai na escolha. -->
        <a [href]="appDoAluno + '?teste=duas-academias'">Aluno em 2 academias</a>
      </div>
    </section>
  `,
})
export class AcessoDeTeste {
  readonly ocupado = input(false);
  readonly escolhido = output<CredencialDeTeste>();
  protected readonly perfis = PERFIS;
  /**
   * O aluno entra pelo app (conta de teste da academia demo). Em dev o app roda na porta 4300;
   * na demonstração publicada, no mesmo domínio em /app/. `?demo=1` faz o app entrar sozinho na
   * demo; `?teste=duas-academias` entra como o aluno com cadastro em 2 academias (login único).
   */
  protected readonly appDoAluno = /^(.+\.)?localhost$/.test(location.hostname)
    ? `${location.protocol}//${location.hostname}:4300/entrar`
    : `${location.origin}/app/entrar`;

  protected escolher({ identificador }: PerfilDeTeste): void {
    this.escolhido.emit({ identificador, senha: SENHA_DO_SEED });
  }
}

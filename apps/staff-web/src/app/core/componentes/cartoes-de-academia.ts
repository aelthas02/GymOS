import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { accentContrast } from '@gymos/ui';
import type { AcademiaDaPessoa } from '../sessao/academia-atual';

/** "Academia Ritmo" vira "AR". */
function iniciais(nome: string): string {
  return nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((palavra) => palavra.charAt(0))
    .join('')
    .toLocaleUpperCase('pt-BR');
}

/**
 * Os cartões de "Escolha a academia" e de "Trocar de academia": o logotipo (ou as iniciais na cor
 * da academia), o nome, o papel e a unidade. Cada cartão leva a cor dela na borda ao focar.
 */
@Component({
  selector: 'app-cartoes-de-academia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    button {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      min-height: 150px;
      padding: 18px 10px 14px;
      border: 2px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
      color: var(--ink);
      font: inherit;
      text-align: center;
      cursor: pointer;
    }
    button:hover:not(:disabled),
    button:focus-visible {
      border-color: var(--c);
      outline: none;
    }
    button[aria-pressed='true'] {
      border-color: var(--c);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 25%, transparent);
    }
    button:disabled {
      cursor: default;
    }
    .logo {
      display: grid;
      place-items: center;
      width: 64px;
      height: 64px;
      overflow: hidden;
      border-radius: 16px;
      background: var(--c);
      color: var(--t);
      font-size: 22px;
      font-weight: var(--font-weight-bold);
    }
    .logo img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .nome {
      font-size: 15px;
      font-weight: var(--font-weight-bold);
    }
    .sub {
      color: var(--muted);
      font-size: 12px;
    }
    .atual {
      color: var(--accent-text);
      font-size: 12px;
      font-weight: var(--font-weight-semibold);
    }
  `,
  template: `
    @for (academia of academias(); track academia.id) {
      <button
        type="button"
        [style.--c]="academia.corDestaque"
        [style.--t]="contraste(academia.corDestaque)"
        [attr.aria-pressed]="academia.id === selecionada()"
        [disabled]="desabilitado() || academia.id === atual()"
        (click)="escolhida.emit(academia)"
      >
        <span class="logo" aria-hidden="true">
          @if (academia.logotipoUrl; as url) {
            <img [src]="url" alt="" />
          } @else {
            {{ iniciais(academia.nome) }}
          }
        </span>
        <span class="nome">{{ academia.nome }}</span>
        <span class="sub"
          >{{ academia.papel }}{{ academia.unidade ? ' · ' + academia.unidade : '' }}</span
        >
        @if (academia.id === atual()) {
          <span class="atual">Academia atual</span>
        }
      </button>
    }
  `,
})
export class CartoesDeAcademia {
  readonly academias = input.required<readonly AcademiaDaPessoa[]>();
  readonly selecionada = input<string | null>(null);
  /** A academia da sessão (na troca): aparece marcada e não é clicável. */
  readonly atual = input<string | null>(null);
  readonly desabilitado = input(false);
  readonly escolhida = output<AcademiaDaPessoa>();

  protected readonly iniciais = iniciais;
  protected readonly contraste = accentContrast;
}

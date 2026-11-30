import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { AlunoEncontrado } from '../models/saude';
import { ESTILOS_DOS_CONTROLES } from '../utils/estilos';

/** A busca de aluno dos formulários da nutrição: o texto e os resultados para escolher. */
@Component({
  selector: 'app-campo-do-aluno',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    ESTILOS_DOS_CONTROLES,
    `
      :host {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      label {
        font-size: 13px;
        font-weight: var(--font-weight-semibold);
      }
      ul {
        display: flex;
        flex-direction: column;
        margin: 0;
        padding: 4px 0;
        border: 1px solid var(--border);
        border-radius: var(--radius-control);
        list-style: none;
      }
      button {
        width: 100%;
        min-height: 40px;
        padding: 0 12px;
        border: 0;
        background: none;
        color: var(--ink);
        font: var(--font-weight-regular) 14px var(--font);
        text-align: left;
        cursor: pointer;
      }
      button:hover,
      button:focus-visible {
        background: var(--page);
      }
    `,
  ],
  template: `
    <label [for]="idDoCampo()">Aluno</label>
    <input
      class="campo"
      type="search"
      inputmode="search"
      autocomplete="off"
      enterkeyhint="next"
      [id]="idDoCampo()"
      [value]="nome()"
      (input)="aoDigitar($event)"
    />
    @if (encontrados().length > 0) {
      <ul aria-label="Alunos encontrados">
        @for (aluno of encontrados(); track aluno.id) {
          <li>
            <button type="button" (click)="escolheu.emit(aluno)">{{ aluno.nome }}</button>
          </li>
        }
      </ul>
    }
  `,
})
export class CampoDoAluno {
  readonly idDoCampo = input.required<string>();
  readonly nome = input('');
  readonly encontrados = input<readonly AlunoEncontrado[]>([]);
  readonly digitou = output<string>();
  readonly escolheu = output<AlunoEncontrado>();

  protected aoDigitar(evento: Event): void {
    this.digitou.emit((evento.target as HTMLInputElement).value);
  }
}

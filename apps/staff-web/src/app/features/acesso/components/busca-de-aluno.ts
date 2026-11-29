import { ChangeDetectionStrategy, Component, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Field, FieldControl } from '@gymos/ui';
import { catchError, debounce, map, of, Subject, switchMap, tap, timer } from 'rxjs';
import { AcoesDeAcesso } from '../data-access/acoes-de-acesso';
import type { AlunoDaBusca } from '../models/acesso';

const ESPERA_DA_BUSCA_MS = 300;
const NENHUM: AlunoDaBusca[] = [];

/** Campo "Aluno": busca pelo nome no servidor e só vale o aluno escolhido na lista. */
@Component({
  selector: 'app-busca-de-aluno',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Field, FieldControl],
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    input {
      box-sizing: border-box;
      width: 100%;
      height: 44px;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
    }
    ul {
      margin: 6px 0 0;
      padding: 4px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      list-style: none;
    }
    li button {
      width: 100%;
      min-height: 40px;
      padding: 0 8px;
      border: 0;
      border-radius: 6px;
      background: none;
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
      text-align: left;
      cursor: pointer;
    }
    li button:hover {
      background: var(--page);
    }
    input:focus-visible,
    li button:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    p {
      margin: 6px 0 0;
      color: var(--muted);
      font-size: 12px;
    }
  `,
  template: `
    <ui-field label="Aluno" [error]="erro()">
      <input
        uiFieldControl
        type="text"
        autocomplete="off"
        enterkeyhint="search"
        placeholder="Buscar pelo nome"
        [value]="texto()"
        (input)="digitar($event)"
      />
    </ui-field>
    @if (sugestoes().length > 0) {
      <ul aria-label="Alunos encontrados">
        @for (sugestao of sugestoes(); track sugestao.id) {
          <li>
            <button type="button" (click)="escolher(sugestao)">{{ sugestao.nome }}</button>
          </li>
        }
      </ul>
    }
    @if (aviso()) {
      <p role="status">{{ aviso() }}</p>
    }
  `,
})
export class BuscaDeAluno {
  private readonly acoes = inject(AcoesDeAcesso);
  private readonly termos = new Subject<string>();

  readonly aluno = model<AlunoDaBusca | null>(null);
  readonly erro = input<string>();

  protected readonly texto = signal('');
  protected readonly sugestoes = signal<readonly AlunoDaBusca[]>([]);
  protected readonly aviso = signal('');

  constructor() {
    this.termos
      .pipe(
        tap(() => this.aviso.set('')),
        debounce(() => timer(ESPERA_DA_BUSCA_MS)),
        switchMap((termo) => {
          if (termo.length < 2) {
            return of({ termo, alunos: NENHUM, aviso: '' });
          }
          return this.acoes.buscarAlunos(termo).pipe(
            map((alunos) => ({
              termo,
              alunos,
              aviso: alunos.length === 0 ? 'Nenhum aluno encontrado.' : '',
            })),
            catchError(() =>
              of({ termo, alunos: NENHUM, aviso: 'Não foi possível buscar os alunos.' }),
            ),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ termo, alunos, aviso }) => {
        // Um aluno escolhido (ou outro texto) enquanto a busca voltava não reabre a lista.
        if (!this.aluno() && termo === this.texto().trim()) {
          this.sugestoes.set(alunos);
          this.aviso.set(aviso);
        }
      });
  }

  limpar(): void {
    this.texto.set('');
    this.sugestoes.set([]);
    this.aluno.set(null);
  }

  protected digitar(evento: Event): void {
    this.texto.set((evento.target as HTMLInputElement).value);
    this.aluno.set(null);
    this.sugestoes.set([]);
    this.termos.next(this.texto().trim());
  }

  protected escolher(aluno: AlunoDaBusca): void {
    this.aluno.set(aluno);
    this.texto.set(aluno.nome);
    this.sugestoes.set([]);
  }
}

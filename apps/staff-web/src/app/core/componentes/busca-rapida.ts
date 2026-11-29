import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { catchError, debounce, map, of, Subject, switchMap, timer } from 'rxjs';

const ESPERA_DA_BUSCA_MS = 300;
const SUGESTOES = 6;

export interface AlunoEncontrado {
  id: string;
  nome: string;
}

let proximo = 0;

/**
 * Busca de aluno das telas de balcão (Início e Recepção): a API procura por nome, CPF ou telefone
 * (`alunos:ver`) e a escolha na lista leva à tela do aluno.
 */
@Component({
  selector: 'app-busca-rapida',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      position: relative;
      display: block;
      min-width: 220px;
    }
    input {
      width: 100%;
      /* O label dos protótipos soma a borda à altura: 46 px no Início, 68 px no balcão. */
      height: 46px;
      padding: 0 14px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
    }
    :host(.busca--grande) input {
      height: 68px;
      padding: 0 20px;
      border: 2px solid var(--ink);
      border-radius: var(--radius-card);
      font-size: 18px;
    }
    input::placeholder {
      color: var(--muted);
      opacity: 1;
    }
    input:focus-visible,
    button:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .resultado {
      position: absolute;
      top: calc(100% + 4px);
      right: 0;
      left: 0;
      z-index: 20;
      margin: 0;
      padding: 4px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      list-style: none;
    }
    li button {
      width: 100%;
      min-height: 40px;
      padding: 0 10px;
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
    p.resultado {
      padding: 12px 14px;
      color: var(--muted);
      font-size: 13px;
    }
  `,
  host: {
    '[class.busca--grande]': 'grande()',
    '(keydown.escape)': 'fechar()',
  },
  template: `
    <label class="ui-sr-only" [for]="id">{{ rotulo() }}</label>
    <input
      [id]="id"
      type="search"
      autocomplete="off"
      enterkeyhint="search"
      [placeholder]="rotulo()"
      [value]="texto()"
      (input)="digitar($event)"
    />
    @if (sugestoes().length > 0) {
      <ul class="resultado" aria-label="Alunos encontrados">
        @for (aluno of sugestoes(); track aluno.id) {
          <li>
            <button type="button" (click)="escolher(aluno)">{{ aluno.nome }}</button>
          </li>
        }
      </ul>
    } @else if (aviso()) {
      <p class="resultado" role="status">{{ aviso() }}</p>
    }
  `,
})
export class BuscaRapida {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly termos = new Subject<string>();

  readonly rotulo = input.required<string>();
  /** O campo grande do balcão (`Recepcao.html`). */
  readonly grande = input(false);
  readonly escolhido = output<AlunoEncontrado>();

  protected readonly id = `busca-rapida-${++proximo}`;
  protected readonly texto = signal('');
  protected readonly sugestoes = signal<readonly AlunoEncontrado[]>([]);
  protected readonly aviso = signal('');

  constructor() {
    this.termos
      .pipe(
        debounce(() => timer(ESPERA_DA_BUSCA_MS)),
        switchMap((termo) => {
          const vazio = { termo, alunos: [] as AlunoEncontrado[], aviso: '' };
          if (termo.length < 2) {
            return of(vazio);
          }
          return this.api
            .get('/api/alunos', { consulta: { busca: termo, limite: SUGESTOES } })
            .pipe(
              map(({ itens }) => ({
                termo,
                alunos: itens.map(({ id, nome }) => ({ id, nome })),
                aviso: itens.length === 0 ? 'Nenhum aluno encontrado.' : '',
              })),
              catchError(() => of({ ...vazio, aviso: 'Não foi possível buscar os alunos.' })),
            );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ termo, alunos, aviso }) => {
        // Resposta de um texto que já mudou não reabre a lista.
        if (termo === this.texto().trim()) {
          this.sugestoes.set(alunos);
          this.aviso.set(aviso);
        }
      });
  }

  protected digitar(evento: Event): void {
    this.texto.set((evento.target as HTMLInputElement).value);
    this.fechar();
    this.termos.next(this.texto().trim());
  }

  protected fechar(): void {
    this.sugestoes.set([]);
    this.aviso.set('');
  }

  protected escolher(aluno: AlunoEncontrado): void {
    this.texto.set('');
    this.fechar();
    this.escolhido.emit(aluno);
  }
}

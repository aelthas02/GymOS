import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { KeyboardSafe } from '@gymos/shared-forms';
import { Button, Checkbox, Modal, Select, type SelectOption } from '@gymos/ui';
import { catchError, of } from 'rxjs';
import { PADROES_DE_MOVIMENTO } from '../utils/apresentacao';

type Alternativa = Schemas['AlternativaDto'];

/** Máximo que a API guarda por exercício. */
const MAXIMO = 10;

export interface AlternativasEscolhidas {
  alternativas: string[];
  padrao: string | null;
}

/**
 * "Alternativas sugeridas" de um exercício (máquina ocupada): as escolhidas pelo professor e as
 * sugeridas pela API (mesmo padrão de movimento, outro equipamento). O professor marca as que o aluno
 * vê primeiro e pode incluir outra pelo nome. Usada na Biblioteca (com o padrão de movimento) e no
 * editor da ficha (só nesta ficha).
 */
@Component({
  selector: 'app-janela-de-alternativas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Checkbox, KeyboardSafe, Modal, Select],
  styles: `
    .ajuda {
      margin: 0 0 12px;
      color: var(--muted);
      font-size: 13px;
      line-height: 18px;
    }
    .lista {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 320px;
      margin: 12px 0;
      padding: 0;
      overflow: auto;
      list-style: none;
    }
    .lista li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 40px;
      padding: 0 4px;
      border-bottom: 1px solid var(--divider);
    }
    .meta {
      color: var(--muted);
      font-size: 12px;
      white-space: nowrap;
    }
    .incluir {
      display: flex;
      gap: 8px;
    }
    .campo {
      flex: 1;
      min-width: 0;
      height: 40px;
      padding: 0 10px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
    }
    .campo:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .rotulo {
      display: block;
      margin-bottom: 6px;
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .aviso {
      margin: 8px 0 0;
      color: var(--muted);
      font-size: 13px;
    }
  `,
  template: `
    <ui-modal [open]="true" (openChange)="fechar.emit()" [heading]="'Alternativas: ' + exercicio()">
      <p class="ajuda">{{ ajuda() }}</p>
      @if (comPadrao()) {
        <span class="rotulo">Padrão de movimento</span>
        <ui-select
          ariaLabel="Padrão de movimento"
          [options]="padroes"
          [value]="padrao()"
          (valueChange)="padrao.set($event)"
        />
      }
      @if (carregando()) {
        <p class="aviso" role="status">Buscando sugestões…</p>
      } @else if (opcoes().length === 0) {
        <p class="aviso">Sem sugestões ainda. Inclua uma alternativa pelo nome.</p>
      }
      <ul class="lista" aria-label="Alternativas sugeridas">
        @for (opcao of opcoes(); track opcao.nome) {
          <li>
            <ui-checkbox
              [checked]="marcadas().includes(opcao.nome)"
              [disabled]="!marcadas().includes(opcao.nome) && marcadas().length >= maximo"
              (checkedChange)="alternar(opcao.nome, $event)"
              >{{ opcao.nome }}</ui-checkbox
            >
            <span class="meta">{{ detalhe(opcao) }}</span>
          </li>
        }
      </ul>
      <form class="incluir" appKeyboardSafe (submit)="incluir($event, campo)">
        <input
          #campo
          class="campo"
          aria-label="Outra alternativa"
          placeholder="Outra alternativa"
          autocomplete="off"
          enterkeyhint="done"
        />
        <ui-button type="submit" variant="outline">Incluir</ui-button>
      </form>
      <ui-button footer variant="outline" (click)="fechar.emit()">Cancelar</ui-button>
      <ui-button footer variant="accent" [loading]="salvando()" (click)="confirmar()">
        Salvar alternativas
      </ui-button>
    </ui-modal>
  `,
})
export class JanelaDeAlternativas {
  private readonly api = inject(CLIENTE_DA_API);

  readonly exercicio = input.required<string>();
  /** As escolhidas hoje; vazia, a janela começa com as que a academia escolheu na biblioteca. */
  readonly escolhidas = input<readonly string[]>([]);
  readonly comPadrao = input(false);
  readonly padraoAtual = input<string | null>(null);
  readonly salvando = input(false);
  readonly ajuda = input(
    'Para quando a máquina estiver ocupada. Marque as que o aluno vê primeiro; as outras sugestões aparecem depois.',
  );

  readonly salvar = output<AlternativasEscolhidas>();
  readonly fechar = output<void>();

  protected readonly maximo = MAXIMO;
  protected readonly padroes: SelectOption[] = [
    { value: '', label: 'Sem padrão (usa o grupo muscular)' },
    ...PADROES_DE_MOVIMENTO.map((padrao) => ({ value: padrao, label: padrao })),
  ];
  protected readonly padrao = signal('');
  protected readonly carregando = signal(true);
  private readonly sugeridas = signal<readonly Alternativa[]>([]);
  private readonly incluidas = signal<readonly string[]>([]);
  protected readonly marcadas = signal<readonly string[]>([]);

  /** As marcadas primeiro (na ordem), depois as sugestões da API e as incluídas pelo nome. */
  protected readonly opcoes = computed<Alternativa[]>(() => {
    const porNome = new Map(this.sugeridas().map((item) => [item.nome, item]));
    const nomes = [
      ...new Set([
        ...this.escolhidas(),
        ...this.incluidas(),
        ...this.sugeridas().map((item) => item.nome),
      ]),
    ];
    return nomes.map(
      (nome) =>
        porNome.get(nome) ?? {
          nome,
          grupoMuscular: null,
          equipamento: null,
          videoUrl: null,
          sugeridaPeloProfessor: true,
        },
    );
  });

  constructor() {
    effect(() => {
      const exercicio = this.exercicio();
      untracked(() => {
        this.padrao.set(this.padraoAtual() ?? '');
        this.carregando.set(true);
        this.api
          .get('/api/treinos/exercicios/alternativas', { consulta: { nome: exercicio } })
          .pipe(catchError(() => of([] as Alternativa[])))
          .subscribe((sugeridas) => {
            this.sugeridas.set(sugeridas);
            const daBiblioteca = sugeridas
              .filter((item) => item.sugeridaPeloProfessor)
              .map((item) => item.nome);
            this.marcadas.set(this.escolhidas().length ? [...this.escolhidas()] : daBiblioteca);
            this.carregando.set(false);
          });
      });
    });
  }

  protected detalhe(opcao: Alternativa): string {
    const partes = [opcao.equipamento, opcao.grupoMuscular].filter(
      (parte): parte is string => parte !== null,
    );
    return [...partes, opcao.sugeridaPeloProfessor ? null : 'sugerida']
      .filter((parte): parte is string => parte !== null)
      .join(' · ');
  }

  protected alternar(nome: string, marcada: boolean): void {
    this.marcadas.update((atuais) =>
      marcada
        ? [...atuais.filter((item) => item !== nome), nome]
        : atuais.filter((item) => item !== nome),
    );
  }

  protected incluir(evento: Event, campo: HTMLInputElement): void {
    evento.preventDefault();
    const nome = campo.value.trim();
    if (!nome || nome.toLocaleLowerCase('pt-BR') === this.exercicio().toLocaleLowerCase('pt-BR')) {
      return;
    }
    this.incluidas.update((atuais) => [...atuais, nome]);
    if (this.marcadas().length < MAXIMO) {
      this.alternar(nome, true);
    }
    campo.value = '';
  }

  protected confirmar(): void {
    this.salvar.emit({
      alternativas: [...this.marcadas()],
      padrao: this.padrao() || null,
    });
  }
}

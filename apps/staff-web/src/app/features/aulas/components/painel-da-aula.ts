import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { KeyboardSafe } from '@gymos/shared-forms';
import { Button, Select, type SelectOption, Toggle } from '@gymos/ui';
import type { Aula, DadosDaAula, Professor } from '../models/aulas';
import { DIAS_CURTOS, horarioDaTela, lerHorario } from '../utils/apresentacao';
import { ESTILOS_DA_CHAVE, ESTILOS_DOS_CONTROLES } from '../utils/estilos';

const MODALIDADES: readonly SelectOption[] = [
  { value: 'coletiva', label: 'Aula coletiva' },
  { value: 'luta', label: 'Luta' },
];

const inteiro = (texto: string, minimo: number, maximo: number): number | null => {
  const numero = Number(texto);
  return /^\d+$/.test(texto) && numero >= minimo && numero <= maximo ? numero : null;
};

type Erros = Partial<Record<'nome' | 'dias' | 'horario' | 'duracao' | 'vagas', string>>;

/** Painel "Nova aula" (e "Editar aula") da grade semanal. Só valida o formato; as regras são da API. */
@Component({
  selector: 'app-painel-da-aula',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Button, Select, Toggle],
  styles: [
    ESTILOS_DOS_CONTROLES,
    ESTILOS_DA_CHAVE,
    `
      :host {
        display: block;
        box-sizing: border-box;
        padding: 20px;
        border: 1px solid var(--accent);
        border-radius: var(--radius-card);
        background: var(--surface);
      }
      h2 {
        margin: 0 0 12px;
        font-size: 16px;
        font-weight: var(--font-weight-bold);
      }
      form {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .linha {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
      }
      .coluna {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
      }
      /* No protótipo os seletores são caixas de 44 px mais a borda. */
      :host ::ng-deep .coluna ui-select select {
        height: 46px;
      }
      .rotulo {
        font-size: 13px;
        font-weight: var(--font-weight-semibold);
      }
      fieldset {
        min-width: 0;
        margin: 0;
        padding: 0;
        border: 0;
      }
      legend {
        margin-bottom: 8px;
        padding: 0;
      }
      .dias {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .dia {
        padding: 7px 12px;
        border: 1px solid var(--border);
        border-radius: 20px;
        background: var(--surface);
        color: var(--ink);
        font: var(--font-weight-semibold) 13px var(--font);
        cursor: pointer;
      }
      .dia[aria-pressed='true'] {
        border-color: var(--ink);
        background: var(--ink);
        color: var(--on-ink);
      }
      .dia:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
      .chave {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        font-size: 14px;
      }
      .chave small {
        display: block;
        color: var(--muted);
        font-size: 12px;
      }
      .acoes {
        display: flex;
        gap: 10px;
      }
      .acoes__salvar {
        flex: 1;
      }
      :host ::ng-deep .acoes button {
        min-height: 44px;
      }
      .erro {
        margin: 0;
        color: var(--badge-late-fg);
        font-size: 13px;
      }
    `,
  ],
  template: `
    <h2 id="painel-aula-titulo">{{ aula() ? 'Editar aula' : 'Nova aula' }}</h2>
    <!-- O dia clicado na grade (professor do dia e reservas), quando há um. -->
    <ng-content select="[ocorrencia]" />
    <form appKeyboardSafe aria-labelledby="painel-aula-titulo" (submit)="enviar($event)">
      <div class="coluna">
        <label class="rotulo" for="aula-nome">Nome da aula</label>
        <input
          #nome
          id="aula-nome"
          class="campo"
          autocomplete="off"
          enterkeyhint="next"
          maxlength="60"
          [attr.aria-invalid]="erros().nome ? 'true' : null"
          [value]="nomeDaAula()"
          (input)="nomeDaAula.set(texto($event))"
        />
        @if (erros().nome) {
          <p class="erro" role="alert">{{ erros().nome }}</p>
        }
      </div>
      <div class="linha">
        <div class="coluna" style="flex: 1 1 140px">
          <span class="rotulo">Modalidade</span>
          <ui-select ariaLabel="Modalidade" [options]="modalidades" [(value)]="modalidade" />
        </div>
        <div class="coluna" style="flex: 1 1 120px">
          <span class="rotulo">Professor</span>
          <ui-select
            ariaLabel="Professor"
            placeholder="Sem professor"
            [options]="opcoesDeProfessor()"
            [(value)]="professorId"
          />
        </div>
      </div>
      <fieldset>
        <legend class="rotulo">Dias da semana</legend>
        <div class="dias">
          @for (dia of opcoesDeDia(); track dia.numero) {
            <button
              type="button"
              class="dia"
              [attr.aria-pressed]="dias().includes(dia.numero)"
              (click)="alternarDia(dia.numero)"
            >
              {{ dia.rotulo }}
            </button>
          }
        </div>
        @if (erros().dias) {
          <p class="erro" role="alert">{{ erros().dias }}</p>
        }
      </fieldset>
      <div class="linha">
        <div class="coluna" style="flex: 1 1 100px">
          <label class="rotulo" for="aula-horario">Horário</label>
          <input
            id="aula-horario"
            class="campo"
            inputmode="numeric"
            autocomplete="off"
            enterkeyhint="next"
            maxlength="5"
            placeholder="19h30"
            [attr.aria-invalid]="erros().horario ? 'true' : null"
            [value]="horario()"
            (input)="horario.set(texto($event))"
          />
        </div>
        <div class="coluna" style="flex: 1 1 100px">
          <label class="rotulo" for="aula-duracao">Duração (min)</label>
          <input
            id="aula-duracao"
            class="campo"
            inputmode="numeric"
            autocomplete="off"
            enterkeyhint="next"
            maxlength="3"
            [attr.aria-invalid]="erros().duracao ? 'true' : null"
            [value]="duracao()"
            (input)="duracao.set(texto($event))"
          />
        </div>
        <div class="coluna" style="flex: 1 1 80px">
          <label class="rotulo" for="aula-vagas">Vagas</label>
          <input
            id="aula-vagas"
            class="campo"
            inputmode="numeric"
            autocomplete="off"
            enterkeyhint="done"
            maxlength="3"
            [attr.aria-invalid]="erros().vagas ? 'true' : null"
            [value]="vagas()"
            (input)="vagas.set(texto($event))"
          />
        </div>
      </div>
      @for (mensagem of errosDosNumeros(); track mensagem) {
        <p class="erro" role="alert">{{ mensagem }}</p>
      }
      <div class="chave">
        <span>Exigir reserva pelo app</span>
        <ui-toggle label="Exigir reserva pelo app" [hideLabel]="true" [(checked)]="exigirReserva" />
      </div>
      <div class="chave">
        <span>Lista de espera quando lotar</span>
        <ui-toggle
          label="Lista de espera quando lotar"
          [hideLabel]="true"
          [(checked)]="listaDeEspera"
        />
      </div>
      <div class="chave">
        <span>
          Notificar os alunos {{ minutosDoLembrete() }} min antes
          <small>Aviso no app para quem reservou</small>
        </span>
        <ui-toggle label="Notificar os alunos antes" [hideLabel]="true" [(checked)]="notificar" />
      </div>
      @if (erro()) {
        <p class="erro" role="alert">{{ erro() }}</p>
      }
      <div class="acoes">
        <ui-button
          class="acoes__salvar"
          variant="accent"
          type="submit"
          [block]="true"
          [loading]="salvando()"
        >
          Salvar aula
        </ui-button>
        <ui-button variant="outline" (click)="limpar()">Cancelar</ui-button>
      </div>
    </form>
  `,
})
export class PainelDaAula {
  /** A aula em edição; nulo é uma aula nova. */
  readonly aula = input<Aula | null>(null);
  readonly professores = input<readonly Professor[]>([]);
  readonly padraoDoLembrete = input(15);
  readonly salvando = input(false);
  readonly erro = input<string | null>(null);

  readonly salvar = output<DadosDaAula>();
  readonly cancelar = output<void>();

  protected readonly modalidades = MODALIDADES;
  protected readonly nomeDaAula = signal('');
  protected readonly modalidade = signal('coletiva');
  protected readonly professorId = signal('');
  protected readonly dias = signal<readonly number[]>([]);
  protected readonly horario = signal('');
  protected readonly duracao = signal('50');
  protected readonly vagas = signal('');
  protected readonly exigirReserva = signal(true);
  protected readonly listaDeEspera = signal(true);
  protected readonly notificar = signal(true);
  protected readonly erros = signal<Erros>({});

  private readonly campoDoNome = viewChild<ElementRef<HTMLInputElement>>('nome');

  protected readonly opcoesDeProfessor = computed(() =>
    this.professores().map((professor) => ({ value: professor.id, label: professor.nome })),
  );
  /** Segunda a sábado, como na tela; o domingo só aparece em aula que já o tenha. */
  protected readonly opcoesDeDia = computed(() =>
    DIAS_CURTOS.map((rotulo, indice) => ({ rotulo, numero: indice + 1 })).filter(
      (dia) => dia.numero < 7 || this.aula()?.dias.includes(7),
    ),
  );
  protected readonly minutosDoLembrete = computed(
    () => this.aula()?.notificarMinutosAntes ?? this.padraoDoLembrete(),
  );
  protected readonly errosDosNumeros = computed(() => {
    const { horario, duracao, vagas } = this.erros();
    return [horario, duracao, vagas].filter((mensagem) => mensagem !== undefined);
  });

  constructor() {
    effect(() => {
      const aula = this.aula();
      untracked(() => this.preencher(aula));
    });
  }

  focar(): void {
    this.campoDoNome()?.nativeElement.focus();
  }

  protected texto(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected alternarDia(dia: number): void {
    this.dias.update((dias) =>
      dias.includes(dia) ? dias.filter((d) => d !== dia) : [...dias, dia].sort((a, b) => a - b),
    );
  }

  /** "Cancelar": descarta o que foi digitado e, na edição, volta para aula nova. */
  limpar(): void {
    this.preencher(null);
    this.cancelar.emit();
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    const nome = this.nomeDaAula().trim();
    const horario = lerHorario(this.horario());
    const duracao = inteiro(this.duracao(), 10, 240);
    const vagas = inteiro(this.vagas(), 1, 500);
    const erros: Erros = {
      ...(nome ? {} : { nome: 'Informe o nome da aula.' }),
      ...(this.dias().length ? {} : { dias: 'Escolha ao menos um dia.' }),
      ...(horario ? {} : { horario: 'Informe o horário, como 19h30.' }),
      ...(duracao ? {} : { duracao: 'A duração vai de 10 a 240 minutos.' }),
      ...(vagas ? {} : { vagas: 'As vagas vão de 1 a 500.' }),
    };
    this.erros.set(erros);
    if (!nome || !this.dias().length || !horario || !duracao || !vagas) {
      return;
    }
    this.salvar.emit({
      nome,
      modalidade: this.modalidade() as DadosDaAula['modalidade'],
      professorId: this.professorId() || null,
      dias: [...this.dias()],
      horario,
      duracaoMinutos: duracao,
      vagas,
      exigirReserva: this.exigirReserva(),
      listaDeEspera: this.listaDeEspera(),
      notificar: this.notificar(),
      notificarMinutosAntes: this.minutosDoLembrete(),
    });
  }

  private preencher(aula: Aula | null): void {
    this.erros.set({});
    this.nomeDaAula.set(aula?.nome ?? '');
    this.modalidade.set(aula?.modalidade ?? 'coletiva');
    this.professorId.set(aula?.professorId ?? '');
    this.dias.set(aula?.dias ?? []);
    this.horario.set(aula ? horarioDaTela(aula.horario) : '');
    this.duracao.set(String(aula?.duracaoMinutos ?? 50));
    this.vagas.set(aula ? String(aula.vagas) : '');
    this.exigirReserva.set(aula?.exigirReserva ?? true);
    this.listaDeEspera.set(aula?.listaDeEspera ?? true);
    this.notificar.set(aula?.notificar ?? true);
  }
}

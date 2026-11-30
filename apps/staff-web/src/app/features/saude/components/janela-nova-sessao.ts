import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { KeyboardSafe } from '@gymos/shared-forms';
import { Button, Modal, Select, type SelectOption } from '@gymos/ui';
import type { NovaSessao, ProfessorDoPersonal } from '../models/personal';
import type { AlunoEncontrado } from '../models/saude';
import { ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import { CampoDoAluno } from './campo-do-aluno';

/** "Agendar sessão" (tela sem referência): aluno, professor, dia e horário. */
@Component({
  selector: 'app-janela-nova-sessao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Button, Modal, Select, CampoDoAluno],
  styles: [ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES],
  template: `
    <ui-modal heading="Agendar sessão" [open]="aberta()" (openChange)="aoMudar($event)">
      <form class="campos" novalidate appKeyboardSafe (submit)="salvar($event)">
        <app-campo-do-aluno
          idDoCampo="sessao-aluno"
          [nome]="nomeDoAluno()"
          [encontrados]="encontrados()"
          (digitou)="digitarAluno($event)"
          (escolheu)="escolherAluno($event)"
        />
        <div class="rotulado">
          <span class="rotulo">Professor</span>
          <ui-select
            ariaLabel="Professor"
            placeholder="Escolha"
            [options]="opcoes()"
            [(value)]="professorId"
          />
        </div>
        <div class="rotulado">
          <label for="sessao-data">Dia</label>
          <input
            id="sessao-data"
            class="campo"
            type="date"
            enterkeyhint="next"
            [min]="hoje()"
            [value]="data()"
            (input)="data.set(valorDe($event))"
          />
        </div>
        <div class="rotulado">
          <label for="sessao-horario">Horário</label>
          <input
            id="sessao-horario"
            class="campo"
            type="time"
            enterkeyhint="done"
            [value]="horario()"
            (input)="horario.set(valorDe($event))"
          />
        </div>
        <p class="nota">A sessão sai do pacote pago do aluno.</p>
        @if (aviso() ?? erro(); as mensagem) {
          <p class="erro" role="alert">{{ mensagem }}</p>
        }
      </form>
      <ui-button footer variant="outline" (click)="fechar.emit()">Cancelar</ui-button>
      <ui-button footer variant="accent" [loading]="salvando()" (click)="salvar()">
        Agendar
      </ui-button>
    </ui-modal>
  `,
})
export class JanelaNovaSessao {
  readonly aberta = input(false);
  readonly hoje = input('');
  readonly professores = input<readonly ProfessorDoPersonal[]>([]);
  readonly encontrados = input<readonly AlunoEncontrado[]>([]);
  readonly salvando = input(false);
  readonly erro = input<string | null>(null);

  readonly buscarAlunos = output<string>();
  readonly agendar = output<NovaSessao>();
  readonly fechar = output<void>();

  protected readonly nomeDoAluno = signal('');
  private readonly alunoId = signal<string | null>(null);
  protected readonly professorId = signal('');
  protected readonly data = signal('');
  protected readonly horario = signal('');
  protected readonly aviso = signal<string | null>(null);

  protected readonly opcoes = computed<SelectOption[]>(() =>
    this.professores().map(({ id, nome }) => ({ value: id, label: nome })),
  );

  constructor() {
    // Cada abertura começa limpa.
    effect(() => {
      if (this.aberta()) {
        untracked(() => this.limpar());
      }
    });
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected digitarAluno(nome: string): void {
    this.nomeDoAluno.set(nome);
    this.alunoId.set(null);
    this.buscarAlunos.emit(nome);
  }

  protected escolherAluno(aluno: AlunoEncontrado): void {
    this.nomeDoAluno.set(aluno.nome);
    this.alunoId.set(aluno.id);
    this.buscarAlunos.emit('');
  }

  protected salvar(evento?: Event): void {
    evento?.preventDefault();
    const alunoId = this.alunoId();
    if (!alunoId) {
      this.aviso.set('Escolha o aluno na lista da busca.');
      return;
    }
    if (!this.professorId() || !this.data() || !this.horario()) {
      this.aviso.set('Escolha o professor, o dia e o horário.');
      return;
    }
    this.aviso.set(null);
    this.agendar.emit({
      alunoId,
      professorId: this.professorId(),
      data: this.data(),
      horario: this.horario(),
    });
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }

  private limpar(): void {
    this.nomeDoAluno.set('');
    this.alunoId.set(null);
    this.professorId.set('');
    this.data.set('');
    this.horario.set('');
    this.aviso.set(null);
    this.buscarAlunos.emit('');
  }
}

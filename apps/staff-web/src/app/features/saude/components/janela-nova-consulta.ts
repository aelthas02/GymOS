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
import type { NovaConsulta, TipoDeConsulta } from '../models/nutricao';
import type { AlunoEncontrado } from '../models/saude';
import { ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import { horaDaConsulta, NOME_DO_TIPO } from '../utils/nutricao';
import { CampoDoAluno } from './campo-do-aluno';

/** Dia e horário com que a janela abre (um horário livre clicado na agenda). */
export interface PreenchimentoDaConsulta {
  data: string;
  horario: string;
}

const AUTOMATICO = 'automatico';
const TIPOS: readonly SelectOption[] = [
  { value: AUTOMATICO, label: 'Automático (primeira ou retorno)' },
  { value: 'primeira', label: NOME_DO_TIPO.primeira },
  { value: 'retorno', label: NOME_DO_TIPO.retorno },
];

/** "Nova consulta" (tela sem referência): aluno, dia, horário livre e tipo. */
@Component({
  selector: 'app-janela-nova-consulta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Button, Modal, Select, CampoDoAluno],
  styles: [ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES],
  template: `
    <ui-modal heading="Nova consulta" [open]="aberta()" (openChange)="aoMudar($event)">
      <form
        id="formulario-da-consulta"
        class="campos"
        novalidate
        appKeyboardSafe
        (submit)="salvar($event)"
      >
        <app-campo-do-aluno
          idDoCampo="consulta-aluno"
          [nome]="nomeDoAluno()"
          [encontrados]="encontrados()"
          (digitou)="digitarAluno($event)"
          (escolheu)="escolherAluno($event)"
        />
        <div class="rotulado">
          <label for="consulta-data">Dia</label>
          <input
            id="consulta-data"
            class="campo"
            type="date"
            enterkeyhint="next"
            [min]="hoje()"
            [value]="data()"
            (input)="escolherData($event)"
          />
        </div>
        <div class="rotulado">
          <span class="rotulo">Horário</span>
          <ui-select
            ariaLabel="Horário"
            [placeholder]="semHorarios()"
            [options]="opcoes()"
            [(value)]="horario"
          />
        </div>
        <div class="rotulado">
          <span class="rotulo">Tipo</span>
          <ui-select ariaLabel="Tipo" [options]="tipos" [(value)]="tipo" />
        </div>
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
export class JanelaNovaConsulta {
  readonly aberta = input(false);
  readonly preenchimento = input<PreenchimentoDaConsulta | null>(null);
  readonly hoje = input('');
  readonly encontrados = input<readonly AlunoEncontrado[]>([]);
  readonly horarios = input<readonly string[]>([]);
  readonly salvando = input(false);
  readonly erro = input<string | null>(null);

  readonly buscarAlunos = output<string>();
  readonly buscarHorarios = output<string>();
  readonly agendar = output<NovaConsulta>();
  readonly fechar = output<void>();

  protected readonly tipos = TIPOS;
  protected readonly nomeDoAluno = signal('');
  private readonly alunoId = signal<string | null>(null);
  protected readonly data = signal('');
  protected readonly horario = signal('');
  protected readonly tipo = signal(AUTOMATICO);
  protected readonly aviso = signal<string | null>(null);

  /** Os livres do dia, mais o clicado na agenda enquanto a lista não chega. */
  protected readonly opcoes = computed<SelectOption[]>(() => {
    const escolhido = this.horario();
    const livres = this.horarios();
    const todos = escolhido && livres.length === 0 ? [escolhido] : livres;
    return todos.map((horario) => ({ value: horario, label: horaDaConsulta(horario) }));
  });
  protected readonly semHorarios = computed(() => {
    if (!this.data()) {
      return 'Escolha o dia';
    }
    return this.horarios().length === 0 ? 'Nenhum horário livre' : 'Escolha';
  });

  constructor() {
    // Cada abertura começa limpa.
    effect(() => {
      if (!this.aberta()) {
        return;
      }
      const inicial = this.preenchimento();
      untracked(() => this.limpar(inicial));
    });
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

  protected escolherData(evento: Event): void {
    const data = (evento.target as HTMLInputElement).value;
    this.data.set(data);
    this.horario.set('');
    this.buscarHorarios.emit(data);
  }

  protected salvar(evento?: Event): void {
    evento?.preventDefault();
    const alunoId = this.alunoId();
    if (!alunoId) {
      this.aviso.set('Escolha o aluno na lista da busca.');
      return;
    }
    if (!this.data() || !this.horario()) {
      this.aviso.set('Escolha o dia e o horário.');
      return;
    }
    this.aviso.set(null);
    const tipo = this.tipo();
    this.agendar.emit({
      alunoId,
      data: this.data(),
      horario: this.horario(),
      ...(tipo === AUTOMATICO ? {} : { tipo: tipo as TipoDeConsulta }),
    });
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }

  private limpar(inicial: PreenchimentoDaConsulta | null): void {
    this.nomeDoAluno.set('');
    this.alunoId.set(null);
    this.data.set(inicial?.data ?? '');
    this.horario.set(inicial?.horario ?? '');
    this.tipo.set(AUTOMATICO);
    this.aviso.set(null);
    this.buscarAlunos.emit('');
    this.buscarHorarios.emit(inicial?.data ?? '');
  }
}

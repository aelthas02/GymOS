import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { KeyboardSafe } from '@gymos/shared-forms';
import { Button, Modal, Toggle } from '@gymos/ui';
import type { NovoPlano } from '../models/nutricao';
import type { AlunoEncontrado } from '../models/saude';
import { ESTILOS_DA_CHAVE, ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import { CampoDoAluno } from './campo-do-aluno';

const OBJETIVOS = ['Emagrecimento', 'Hipertrofia', 'Manutenção', 'Reeducação alimentar'];

/** "Novo plano alimentar" (tela sem referência). É dado de saúde: pede a autorização do aluno. */
@Component({
  selector: 'app-janela-novo-plano',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Button, Modal, Toggle, CampoDoAluno],
  styles: [ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES, ESTILOS_DA_CHAVE],
  template: `
    <ui-modal heading="Novo plano alimentar" [open]="aberta()" (openChange)="aoMudar($event)">
      <form class="campos" novalidate appKeyboardSafe (submit)="salvar($event)">
        <app-campo-do-aluno
          idDoCampo="plano-aluno"
          [nome]="nomeDoAluno()"
          [encontrados]="encontrados()"
          (digitou)="digitarAluno($event)"
          (escolheu)="escolherAluno($event)"
        />
        <div class="rotulado">
          <label for="plano-objetivo">Objetivo</label>
          <input
            id="plano-objetivo"
            class="campo"
            list="plano-objetivos"
            autocomplete="off"
            enterkeyhint="next"
            maxlength="60"
            [value]="objetivo()"
            (input)="digitar('objetivo', $event)"
          />
          <datalist id="plano-objetivos">
            @for (sugestao of objetivos; track sugestao) {
              <option [value]="sugestao"></option>
            }
          </datalist>
        </div>
        <div class="rotulado">
          <label for="plano-kcal">Calorias por dia (kcal)</label>
          <input
            id="plano-kcal"
            class="campo"
            inputmode="numeric"
            autocomplete="off"
            enterkeyhint="next"
            maxlength="4"
            [value]="kcal()"
            (input)="digitar('kcal', $event)"
          />
        </div>
        <div class="rotulado">
          <label for="plano-orientacoes">Orientações</label>
          <textarea
            id="plano-orientacoes"
            class="campo campo--texto"
            rows="4"
            maxlength="4000"
            [value]="orientacoes()"
            (input)="digitar('orientacoes', $event)"
          ></textarea>
        </div>
        <div class="chave">
          <span>Aluno autorizou o registro</span>
          <ui-toggle
            label="Aluno autorizou o registro"
            [hideLabel]="true"
            [(checked)]="autorizou"
          />
        </div>
        <div class="chave">
          <span>Enviar ao app do aluno</span>
          <ui-toggle label="Enviar ao app do aluno" [hideLabel]="true" [(checked)]="enviar" />
        </div>
        @if (aviso() ?? erro(); as mensagem) {
          <p class="erro" role="alert">{{ mensagem }}</p>
        }
      </form>
      <ui-button footer variant="outline" (click)="fechar.emit()">Cancelar</ui-button>
      <ui-button footer variant="accent" [loading]="salvando()" (click)="salvar()">
        Salvar plano
      </ui-button>
    </ui-modal>
  `,
})
export class JanelaNovoPlano {
  readonly aberta = input(false);
  readonly encontrados = input<readonly AlunoEncontrado[]>([]);
  readonly salvando = input(false);
  readonly erro = input<string | null>(null);
  /** A autorização já registrada do aluno escolhido (a chave liga sozinha). */
  readonly autorizacaoRegistrada = input<{ alunoId: string; autorizado: boolean } | null>(null);

  readonly buscarAlunos = output<string>();
  readonly alunoEscolhido = output<string>();
  readonly criar = output<NovoPlano>();
  readonly fechar = output<void>();

  protected readonly objetivos = OBJETIVOS;
  protected readonly nomeDoAluno = signal('');
  private readonly alunoId = signal<string | null>(null);
  protected readonly objetivo = signal('');
  protected readonly kcal = signal('');
  protected readonly orientacoes = signal('');
  /** Começa desligada: só liga sozinha se o aluno já autorizou. */
  protected readonly autorizou = signal(false);
  protected readonly enviar = signal(true);
  protected readonly aviso = signal<string | null>(null);

  private readonly campos = {
    objetivo: this.objetivo,
    kcal: this.kcal,
    orientacoes: this.orientacoes,
  };

  constructor() {
    effect(() => {
      if (this.aberta()) {
        untracked(() => this.limpar());
      }
    });
    effect(() => {
      const registrada = this.autorizacaoRegistrada();
      untracked(() => {
        if (registrada && registrada.alunoId === this.alunoId()) {
          this.autorizou.set(registrada.autorizado);
        }
      });
    });
  }

  protected digitarAluno(nome: string): void {
    this.nomeDoAluno.set(nome);
    this.alunoId.set(null);
    this.autorizou.set(false);
    this.buscarAlunos.emit(nome);
  }

  protected escolherAluno(aluno: AlunoEncontrado): void {
    this.nomeDoAluno.set(aluno.nome);
    this.alunoId.set(aluno.id);
    this.buscarAlunos.emit('');
    this.alunoEscolhido.emit(aluno.id);
  }

  protected digitar(campo: 'objetivo' | 'kcal' | 'orientacoes', evento: Event): void {
    this.campos[campo].set((evento.target as HTMLInputElement | HTMLTextAreaElement).value);
  }

  protected salvar(evento?: Event): void {
    evento?.preventDefault();
    const alunoId = this.alunoId();
    const kcal = this.kcal().trim();
    if (!alunoId) {
      this.aviso.set('Escolha o aluno na lista da busca.');
      return;
    }
    if (!this.objetivo().trim() || !/^\d{3,4}$/.test(kcal)) {
      this.aviso.set('Informe o objetivo e as calorias por dia.');
      return;
    }
    if (!this.autorizou()) {
      this.aviso.set('Sem a autorização do aluno, o plano não pode ser salvo.');
      return;
    }
    this.aviso.set(null);
    this.criar.emit({
      alunoId,
      objetivo: this.objetivo().trim(),
      kcal: Number(kcal),
      orientacoes: this.orientacoes().trim() || null,
      alunoAutorizou: true,
      enviarAoApp: this.enviar(),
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
    this.objetivo.set('');
    this.kcal.set('');
    this.orientacoes.set('');
    this.autorizou.set(false);
    this.enviar.set(true);
    this.aviso.set(null);
    this.buscarAlunos.emit('');
  }
}

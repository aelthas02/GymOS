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
import type { PacoteVendido, ProfessorDoPersonal, VendaDePacote } from '../models/personal';
import type { AlunoEncontrado } from '../models/saude';
import { ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import { lerCentavos } from '../utils/nutricao';
import { CampoDoAluno } from './campo-do-aluno';

const FORMAS: readonly SelectOption[] = [
  { value: 'pix', label: 'PIX' },
  { value: 'boleto', label: 'Boleto' },
  { value: 'link', label: 'Link de pagamento' },
];

/** "Vender pacote" (tela sem referência): a venda e, depois dela, como o aluno paga. */
@Component({
  selector: 'app-janela-vender-pacote',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Button, Modal, Select, CampoDoAluno],
  styles: [ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES],
  template: `
    <ui-modal heading="Vender pacote" [open]="aberta()" (openChange)="aoMudar($event)">
      @if (vendido(); as venda) {
        <div class="campos">
          <p class="nota">
            Cobrança criada. As sessões são liberadas depois que o pagamento for confirmado.
          </p>
          @if (venda.pixCopiaECola) {
            <div class="rotulado">
              <label for="pacote-pix">PIX copia e cola</label>
              <input id="pacote-pix" class="campo" readonly [value]="venda.pixCopiaECola" />
            </div>
          }
          @if (venda.url) {
            <div class="rotulado">
              <label for="pacote-link">Link de pagamento</label>
              <input id="pacote-link" class="campo" readonly [value]="venda.url" />
            </div>
          }
        </div>
      } @else {
        <form class="campos" novalidate appKeyboardSafe (submit)="salvar($event)">
          <app-campo-do-aluno
            idDoCampo="pacote-aluno"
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
            <label for="pacote-sessoes">Número de sessões</label>
            <input
              id="pacote-sessoes"
              class="campo"
              inputmode="numeric"
              autocomplete="off"
              enterkeyhint="next"
              maxlength="3"
              [value]="sessoes()"
              (input)="digitarSessoes($event)"
            />
          </div>
          <div class="rotulado">
            <label for="pacote-valor">Valor do pacote (R$)</label>
            <input
              id="pacote-valor"
              class="campo"
              inputmode="decimal"
              autocomplete="off"
              enterkeyhint="done"
              maxlength="9"
              [value]="valor()"
              (input)="digitarValor($event)"
            />
          </div>
          <div class="rotulado">
            <span class="rotulo">Forma de pagamento</span>
            <ui-select ariaLabel="Forma de pagamento" [options]="formas" [(value)]="forma" />
          </div>
          @if (aviso() ?? erro(); as mensagem) {
            <p class="erro" role="alert">{{ mensagem }}</p>
          }
        </form>
      }
      @if (vendido()) {
        <ui-button footer variant="accent" (click)="fechar.emit()">Pronto</ui-button>
      }
      @if (!vendido()) {
        <ui-button footer variant="outline" (click)="fechar.emit()">Cancelar</ui-button>
      }
      @if (!vendido()) {
        <ui-button footer variant="accent" [loading]="salvando()" (click)="salvar()">
          Criar cobrança
        </ui-button>
      }
    </ui-modal>
  `,
})
export class JanelaVenderPacote {
  readonly aberta = input(false);
  readonly professores = input<readonly ProfessorDoPersonal[]>([]);
  readonly encontrados = input<readonly AlunoEncontrado[]>([]);
  readonly vendido = input<PacoteVendido | null>(null);
  readonly salvando = input(false);
  readonly erro = input<string | null>(null);

  readonly buscarAlunos = output<string>();
  readonly vender = output<VendaDePacote>();
  readonly fechar = output<void>();

  protected readonly formas = FORMAS;
  protected readonly nomeDoAluno = signal('');
  private readonly alunoId = signal<string | null>(null);
  protected readonly professorId = signal('');
  protected readonly sessoes = signal('');
  protected readonly valor = signal('');
  protected readonly forma = signal('pix');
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

  protected digitarSessoes(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    entrada.value = entrada.value.replace(/\D/g, '');
    this.sessoes.set(entrada.value);
  }

  protected digitarValor(evento: Event): void {
    this.valor.set((evento.target as HTMLInputElement).value);
  }

  protected salvar(evento?: Event): void {
    evento?.preventDefault();
    const alunoId = this.alunoId();
    if (!alunoId) {
      this.aviso.set('Escolha o aluno na lista da busca.');
      return;
    }
    const sessoes = Number(this.sessoes());
    const valorCentavos = lerCentavos(this.valor());
    if (!this.professorId() || !sessoes || !valorCentavos) {
      this.aviso.set('Informe o professor, o número de sessões e o valor.');
      return;
    }
    this.aviso.set(null);
    this.vender.emit({
      alunoId,
      professorId: this.professorId(),
      sessoes,
      valorCentavos,
      forma: this.forma() as VendaDePacote['forma'],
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
    this.sessoes.set('4');
    this.valor.set('');
    this.forma.set('pix');
    this.aviso.set(null);
    this.buscarAlunos.emit('');
  }
}

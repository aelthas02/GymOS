import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Button, Field, Select, type SelectOption, ToastService } from '@gymos/ui';
import { finalize } from 'rxjs';
import { AcoesDeAcesso } from '../data-access/acoes-de-acesso';
import type { AlunoDaBusca, Dispositivo, TipoDeBiometria } from '../models/acesso';
import { mensagemDaApi } from '../utils/apresentacao';
import { BuscaDeAluno } from './busca-de-aluno';
import { Camera } from './camera';
import { ESTILOS_DO_CARTAO } from './estilos';

const METODOS: readonly SelectOption[] = [
  { value: 'facial', label: 'Facial' },
  { value: 'biometria', label: 'Biometria' },
];

/** "Cadastro de face e biometria": o pedido vai ao equipamento; o template não passa pelo painel. */
@Component({
  selector: 'app-cadastro-biometrico',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Field, Select, BuscaDeAluno, Camera],
  styles: [
    ESTILOS_DO_CARTAO,
    `
      :host {
        display: block;
      }
      h2 {
        margin-bottom: 12px;
      }
      .campos {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: flex-start;
      }
      .campos app-busca-de-aluno {
        flex: 1 1 200px;
      }
      .campos ui-field {
        flex: 1 1 140px;
      }
      ui-select {
        min-width: 0;
      }
      /* A caixa do protótipo mede 46 px (44 mais a borda). */
      :host ::ng-deep .campos select {
        height: 46px;
      }
      .previa {
        margin: 14px 0;
      }
      .digital {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 120px;
        padding: 0 16px;
        border: 2px dashed var(--border);
        border-radius: 12px;
        color: var(--muted);
        font-size: 13px;
        text-align: center;
      }
      .falha {
        margin: 0 0 12px;
        color: var(--badge-late-fg);
        font-size: 13px;
      }
    `,
  ],
  template: `
    <section class="cartao">
      <h2>Cadastro de face e biometria</h2>
      <div class="campos">
        <app-busca-de-aluno [(aluno)]="aluno" [erro]="erroDoAluno()" />
        <ui-field label="Método">
          <ui-select ariaLabel="Método" [options]="metodos" [(value)]="metodo" />
        </ui-field>
      </div>
      <div class="previa">
        @if (metodo() === 'facial') {
          <app-camera />
        } @else {
          <div class="digital">A digital é lida no leitor do equipamento.</div>
        }
      </div>
      @if (falha()) {
        <p class="falha" role="alert">{{ falha() }}</p>
      }
      <ui-button size="lg" [loading]="enviando()" (click)="enviar()">Capturar e salvar</ui-button>
    </section>
  `,
})
export class CadastroBiometrico {
  private readonly acoes = inject(AcoesDeAcesso);
  private readonly toast = inject(ToastService);
  private readonly busca = viewChild.required(BuscaDeAluno);

  readonly dispositivos = input.required<readonly Dispositivo[]>();

  protected readonly metodos = METODOS;
  protected readonly metodo = signal('facial');
  protected readonly aluno = signal<AlunoDaBusca | null>(null);
  protected readonly erroDoAluno = signal<string | undefined>(undefined);
  protected readonly falha = signal('');
  protected readonly enviando = signal(false);

  protected enviar(): void {
    const aluno = this.aluno();
    const tipo = this.metodo() as TipoDeBiometria;
    this.erroDoAluno.set(aluno ? undefined : 'Escolha o aluno na lista.');
    this.falha.set('');
    if (!aluno || this.enviando()) {
      return;
    }
    const equipamento = this.dispositivos().find((d) => d.online && d.metodos.includes(tipo));
    if (!equipamento) {
      this.falha.set('Nenhum equipamento online faz esse cadastro agora.');
      return;
    }
    this.enviando.set(true);
    this.acoes
      .cadastrarBiometria(aluno.id, tipo, equipamento.id)
      .pipe(finalize(() => this.enviando.set(false)))
      .subscribe({
        next: () => {
          this.toast.show({
            message: `Pedido enviado. Conclua o cadastro de ${aluno.nome} no equipamento ${equipamento.nome}.`,
            tone: 'success',
          });
          this.busca().limpar();
        },
        error: (erro: unknown) =>
          this.falha.set(mensagemDaApi(erro, 'Não foi possível enviar o cadastro.')),
      });
  }
}

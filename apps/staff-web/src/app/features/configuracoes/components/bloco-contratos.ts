import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { OnlyNumbers, PERMISSION_CHECKER } from '@gymos/shared-forms';
import { Field, FieldControl, StatusFlow, type StatusStep, ToastService } from '@gymos/ui';
import { type ConfiguracaoDeContrato, ContratosStore } from '../data-access/contratos.store';
import { inteiroEntre, mensagemDoCampo } from '../utils/formulario';
import { CartaoDoBloco } from './cartao-do-bloco';
import { ESTILOS_DOS_CAMPOS } from './estilos';

const campoNumerico = (minimo: number, maximo: number) =>
  new FormControl('', { nonNullable: true, validators: [inteiroEntre(minimo, maximo)] });

/** "Contratos e atraso": tolerância e reativação, com o caminho das situações do contrato. */
@Component({
  selector: 'app-bloco-contratos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ContratosStore],
  imports: [ReactiveFormsModule, CartaoDoBloco, Field, FieldControl, OnlyNumbers, StatusFlow],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      .contratos {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .campos > ui-field {
        flex-basis: 150px;
      }
      .campos > .contratos__reativacao {
        flex-basis: 200px;
      }
      :host ::ng-deep ui-status-flow ol {
        font-size: 12px;
      }
      :host ::ng-deep ui-status-flow li + li::before {
        color: var(--ink);
        font-weight: var(--font-weight-semibold);
      }
      :host ::ng-deep ui-status-flow .ui-status-flow__step {
        padding: 5px 10px;
        border-radius: 14px;
      }
    `,
  ],
  host: { style: 'display: flex; flex-direction: column' },
  template: `
    <app-cartao-do-bloco
      titulo="Contratos e atraso"
      subtitulo="Evita encerrar e gerar nova adesão sem necessidade"
      [podeEditar]="podeEditar"
      [estado]="store.configuracao.estado()"
      [salvando]="store.configuracao.salvando()"
      [erroAoSalvar]="store.configuracao.erroAoSalvar()"
      (salvar)="salvar()"
      (tentarDeNovo)="store.configuracao.carregar()"
    >
      <div class="contratos" [formGroup]="form">
        <div class="campos">
          <ui-field label="Tolerância de atraso (dias)" [error]="erros().tolerancia">
            <input
              uiFieldControl
              class="campo"
              formControlName="toleranciaDias"
              appOnlyNumbers
              inputmode="numeric"
              autocomplete="off"
              enterkeyhint="next"
            />
          </ui-field>
          <ui-field
            class="contratos__reativacao"
            label="Reativar sem nova adesão até (dias)"
            [error]="erros().reativacao"
          >
            <input
              uiFieldControl
              class="campo"
              formControlName="reativacaoDias"
              appOnlyNumbers
              inputmode="numeric"
              autocomplete="off"
              enterkeyhint="done"
              [readonly]="!editaTudo"
            />
          </ui-field>
        </div>
        <p class="texto">
          Dentro da tolerância, o contrato continua ativo e o atraso não gera encerramento. Passou
          do prazo, o contrato é encerrado. Se o aluno voltar dentro do segundo prazo, o sistema
          reativa o mesmo contrato, sem contar como nova adesão.
        </p>
        <ui-status-flow label="Situações do contrato" [steps]="passos()" />
      </div>
    </app-cartao-do-bloco>
  `,
})
export class BlocoContratos {
  protected readonly store = inject(ContratosStore);
  private readonly toast = inject(ToastService);
  private readonly permissoes = inject(PERMISSION_CHECKER);

  protected readonly podeEditar = this.permissoes.pode('configuracoes.contratos:editar');
  /**
   * O Gerente edita só a tolerância (Permissões). O catálogo não tem permissão por campo: o resto do
   * bloco exige também `criar`, que só o Administrador tem por padrão.
   */
  protected readonly editaTudo =
    this.podeEditar && this.permissoes.pode('configuracoes.contratos:criar');

  protected readonly form = new FormGroup({
    toleranciaDias: campoNumerico(1, 90),
    reativacaoDias: campoNumerico(0, 365),
  });

  private readonly enviado = signal(false);
  private readonly eventos = toSignal(this.form.events, { initialValue: null });

  protected readonly erros = computed(() => {
    this.eventos();
    const enviado = this.enviado();
    return {
      tolerancia: mensagemDoCampo(this.form.controls.toleranciaDias, enviado),
      reativacao: mensagemDoCampo(this.form.controls.reativacaoDias, enviado),
    };
  });
  protected readonly passos = computed<readonly StatusStep[]>(() => {
    this.eventos();
    const dias = this.form.controls.toleranciaDias.value;
    return [
      { label: 'Ativo', tone: 'ok' },
      { label: 'A vencer', tone: 'soon' },
      { label: `Tolerância ${dias} ${dias === '1' ? 'dia' : 'dias'}`, tone: 'soon' },
      { label: 'Encerrado', tone: 'late' },
    ];
  });

  constructor() {
    effect(() => {
      const dados = this.store.configuracao.dados();
      if (dados) {
        untracked(() => this.preencher(dados));
      }
    });
    this.store.configuracao.carregar();
  }

  protected salvar(): void {
    this.enviado.set(true);
    const atual = this.store.configuracao.dados();
    if (this.form.invalid || !atual) {
      return;
    }
    const { toleranciaDias, reativacaoDias } = this.form.getRawValue();
    this.store.salvar(
      {
        toleranciaDias: Number(toleranciaDias),
        reativacaoDias: this.editaTudo ? Number(reativacaoDias) : atual.reativacaoDias,
        // Sem campo nesta tela: volta como veio.
        trancamentoMaximoDias: atual.trancamentoMaximoDias,
      },
      () => this.toast.show({ message: 'Contratos e atraso salvos.', tone: 'success' }),
    );
  }

  private preencher(dados: ConfiguracaoDeContrato): void {
    this.enviado.set(false);
    this.form.reset({
      toleranciaDias: String(dados.toleranciaDias),
      reativacaoDias: String(dados.reativacaoDias),
    });
    if (!this.podeEditar) {
      this.form.disable();
    }
  }
}

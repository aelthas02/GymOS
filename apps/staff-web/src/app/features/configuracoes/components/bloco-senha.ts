import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CampoDeSenha, Validadores } from '@gymos/shared-forms';
import { Field, FieldControl, ToastService } from '@gymos/ui';
import { finalize } from 'rxjs';
import { TROCA_DE_SENHA } from '../data-access/troca-de-senha';
import { mensagemDaApi } from '../utils/erros';
import { mensagemDoCampo } from '../utils/formulario';
import { CartaoDoBloco } from './cartao-do-bloco';
import { ESTILOS_DOS_CAMPOS } from './estilos';

/**
 * "Alterar senha" do próprio login (E3): qualquer usuário logado troca a sua, sem permissão própria.
 * Vale só para esta academia; as outras sessões da conta são encerradas pela API.
 */
@Component({
  selector: 'app-bloco-senha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, CampoDeSenha, CartaoDoBloco, Field, FieldControl],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      .senha {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .senha__mostrar {
        align-self: flex-start;
        min-height: 44px;
        padding: 0;
        border: 0;
        background: none;
        color: var(--accent-text);
        font: var(--font-weight-semibold) 13px var(--font);
        cursor: pointer;
      }
      .senha__mostrar:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
    `,
  ],
  host: { style: 'display: flex; flex-direction: column' },
  template: `
    <app-cartao-do-bloco
      titulo="Alterar senha"
      subtitulo="Troque a senha do seu login nesta academia"
      [podeEditar]="true"
      [salvando]="salvando()"
      [erroAoSalvar]="erroAoSalvar()"
      (salvar)="salvar()"
    >
      <div class="senha" [formGroup]="form">
        <ui-field label="Senha atual" [error]="erros().atual">
          <input
            uiFieldControl
            class="campo"
            appSenha
            formControlName="atual"
            [attr.type]="tipo()"
          />
        </ui-field>
        <ui-field label="Nova senha" [error]="erros().nova">
          <input
            uiFieldControl
            class="campo"
            appSenha="nova"
            formControlName="nova"
            [attr.type]="tipo()"
          />
        </ui-field>
        <ui-field label="Confirmar nova senha" [error]="erros().confirmacao">
          <input
            uiFieldControl
            class="campo"
            appSenha="nova"
            formControlName="confirmacao"
            [attr.type]="tipo()"
          />
        </ui-field>
        <p class="texto">
          Ao menos 8 caracteres, com letra e número. Os outros aparelhos conectados saem da conta.
        </p>
        <button
          type="button"
          class="senha__mostrar"
          [attr.aria-pressed]="mostrando()"
          (click)="mostrando.set(!mostrando())"
        >
          {{ mostrando() ? 'Ocultar senhas' : 'Mostrar senhas' }}
        </button>
      </div>
    </app-cartao-do-bloco>
  `,
})
export class BlocoSenha {
  private readonly trocar = inject(TROCA_DE_SENHA);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /** Mostrar ou ocultar as três senhas de uma vez. */
  protected readonly mostrando = signal(false);
  protected readonly tipo = computed(() => (this.mostrando() ? 'text' : 'password'));

  protected readonly form = new FormGroup({
    atual: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    nova: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validadores.senhaForte],
    }),
    confirmacao: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected readonly salvando = signal(false);
  protected readonly erroAoSalvar = signal<string | null>(null);
  private readonly enviado = signal(false);
  private readonly eventos = toSignal(this.form.events, { initialValue: null });

  protected readonly erros = computed(() => {
    this.eventos();
    const enviado = this.enviado();
    const { atual, nova, confirmacao } = this.form.controls;
    const diferente =
      (confirmacao.touched || enviado) &&
      confirmacao.value !== '' &&
      confirmacao.value !== nova.value;
    return {
      atual: mensagemDoCampo(atual, enviado),
      nova: mensagemDoCampo(nova, enviado),
      confirmacao: diferente ? 'As senhas não conferem.' : mensagemDoCampo(confirmacao, enviado),
    };
  });

  protected salvar(): void {
    this.enviado.set(true);
    const { atual, nova, confirmacao } = this.form.getRawValue();
    if (!this.trocar || this.form.invalid || nova !== confirmacao || this.salvando()) {
      return;
    }
    this.salvando.set(true);
    this.erroAoSalvar.set(null);
    this.trocar(atual, nova)
      .pipe(
        finalize(() => this.salvando.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.enviado.set(false);
          this.mostrando.set(false);
          this.form.reset();
          this.toast.show({ message: 'Senha alterada.', tone: 'success' });
        },
        error: (falha: unknown) =>
          this.erroAoSalvar.set(mensagemDaApi(falha, 'Não foi possível trocar a senha.')),
      });
  }
}

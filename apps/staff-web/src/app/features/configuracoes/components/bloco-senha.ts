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
import { CampoDeSenha, PERMISSION_CHECKER, Validadores } from '@gymos/shared-forms';
import { Field, FieldControl, ToastService } from '@gymos/ui';
import { finalize } from 'rxjs';
import { TROCA_DE_SENHA } from '../data-access/troca-de-senha';
import { mensagemDaApi } from '../utils/erros';
import { mensagemDoCampo } from '../utils/formulario';
import { CartaoDoBloco } from './cartao-do-bloco';
import { ESTILOS_DOS_CAMPOS } from './estilos';

/** "Alterar senha" do próprio login. Só aparece quando houver como trocar (`TROCA_DE_SENHA`). */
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
    `,
  ],
  host: { style: 'display: flex; flex-direction: column' },
  template: `
    <app-cartao-do-bloco
      titulo="Alterar senha"
      subtitulo="Troque a senha do seu login"
      [podeEditar]="podeEditar"
      [salvando]="salvando()"
      [erroAoSalvar]="erroAoSalvar()"
      (salvar)="salvar()"
    >
      <div class="senha" [formGroup]="form">
        <ui-field label="Senha atual" [error]="erros().atual">
          <input uiFieldControl class="campo" appSenha formControlName="atual" />
        </ui-field>
        <ui-field label="Nova senha" [error]="erros().nova">
          <input uiFieldControl class="campo" appSenha="nova" formControlName="nova" />
        </ui-field>
        <ui-field label="Confirmar nova senha" [error]="erros().confirmacao">
          <input uiFieldControl class="campo" appSenha="nova" formControlName="confirmacao" />
        </ui-field>
      </div>
    </app-cartao-do-bloco>
  `,
})
export class BlocoSenha {
  private readonly trocar = inject(TROCA_DE_SENHA);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode('configuracoes.senha:editar');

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
          this.form.reset();
          this.toast.show({ message: 'Senha alterada.', tone: 'success' });
        },
        error: (falha: unknown) =>
          this.erroAoSalvar.set(mensagemDaApi(falha, 'Não foi possível trocar a senha.')),
      });
  }
}

import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  CampoDeCodigo,
  CampoDeSenha,
  KeyboardSafe,
  MascaraCpfOuEmail,
  mensagemVisivel,
  Validadores,
} from '@gymos/shared-forms';
import { Field, FieldControl } from '@gymos/ui';
import { merge } from 'rxjs';
import { mensagemDoErro } from '../../../core/mensagem-da-api';
import { AuthStore } from '../../../core/sessao/auth.store';
import { ESTILOS_DA_ENTRADA } from '../components/estilos-da-entrada';
import { LayoutDeEntrada } from '../components/layout-de-entrada';
import { destinoDepoisDaEntrada } from '../utils/destino';
import { cpfOuEmail } from '../utils/identificador';

export const CODIGO_RECUSADO =
  'Código inválido ou vencido. Confira o código e o CPF ou e-mail, ou peça outro na recepção.';

/** Primeiro acesso (`/primeiro-acesso`, sem referência): código da recepção e a senha nova. */
@Component({
  selector: 'app-primeiro-acesso-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    LayoutDeEntrada,
    Field,
    FieldControl,
    MascaraCpfOuEmail,
    CampoDeCodigo,
    CampoDeSenha,
    KeyboardSafe,
  ],
  styles: [ESTILOS_DA_ENTRADA, '.codigo { text-transform: uppercase; }'],
  template: `
    <app-layout-de-entrada
      heading="Primeiro acesso"
      texto="Use o código que a recepção enviou e crie a sua senha."
    >
      <form appKeyboardSafe novalidate [formGroup]="form" (ngSubmit)="criarSenha()">
        <ui-field label="CPF ou e-mail" [error]="erroDoIdentificador() ?? undefined">
          <input
            uiFieldControl
            appCpfOuEmail
            class="entrada__campo"
            formControlName="identificador"
          />
        </ui-field>
        <ui-field label="Código" [error]="erroDoCodigo() ?? undefined">
          <input
            uiFieldControl
            appCodigo
            class="entrada__campo codigo"
            enterkeyhint="next"
            maxlength="32"
            formControlName="codigo"
          />
        </ui-field>
        <ui-field
          label="Crie uma senha"
          hint="8 caracteres ou mais, com letras e números."
          [error]="erroDaSenha() ?? undefined"
        >
          <input uiFieldControl appSenha="nova" class="entrada__campo" formControlName="senha" />
        </ui-field>
        @if (erro()) {
          <div class="entrada__aviso" role="alert">{{ erro() }}</div>
        }
        <button
          type="submit"
          class="entrada__botao"
          [disabled]="enviando()"
          [attr.aria-busy]="enviando()"
        >
          Criar senha e entrar
        </button>
      </form>
      <ng-container ngProjectAs="[rodape]">
        <div class="entrada__rodape">Já tem senha?</div>
        <a class="entrada__secundario" routerLink="/entrar" queryParamsHandling="preserve">
          Voltar para Entrar
        </a>
      </ng-container>
    </app-layout-de-entrada>
  `,
})
export class PrimeiroAcessoPage {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);

  protected readonly form = new FormGroup({
    identificador: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, cpfOuEmail],
    }),
    codigo: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    senha: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validadores.senhaForte],
    }),
  });

  protected readonly enviado = signal(false);
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  private readonly recusado = signal(false);

  private readonly eventos = toSignal(this.form.events, { initialValue: null });
  protected readonly erroDoIdentificador = computed(() => {
    this.eventos();
    return mensagemVisivel(this.form.controls.identificador, this.enviado());
  });
  protected readonly erroDoCodigo = computed(() => {
    this.eventos();
    return this.recusado()
      ? CODIGO_RECUSADO
      : mensagemVisivel(this.form.controls.codigo, this.enviado());
  });
  protected readonly erroDaSenha = computed(() => {
    this.eventos();
    return mensagemVisivel(this.form.controls.senha, this.enviado());
  });

  constructor() {
    const { identificador, codigo } = this.form.controls;
    // A recusa vale para o par digitado: mudou um deles, o erro sai.
    merge(identificador.valueChanges, codigo.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.recusado.set(false));
  }

  protected criarSenha(): void {
    this.enviado.set(true);
    this.erro.set(null);
    if (this.form.invalid || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    const { identificador, codigo, senha } = this.form.getRawValue();
    this.auth.primeiroAcesso(identificador.trim(), codigo.trim(), senha).subscribe({
      next: () =>
        void this.router.navigateByUrl(
          destinoDepoisDaEntrada(this.rota.snapshot.queryParamMap.get('voltar')),
        ),
      error: (falha: unknown) => {
        this.enviando.set(false);
        if (falha instanceof HttpErrorResponse && falha.status === 401) {
          this.recusado.set(true);
        } else {
          this.erro.set(mensagemDoErro(falha));
        }
      },
    });
  }
}

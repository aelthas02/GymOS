import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { KeyboardSafe, MascaraCpfOuEmail, mensagemVisivel } from '@gymos/shared-forms';
import { Field, FieldControl } from '@gymos/ui';
import { mensagemDoErro } from '../../../core/mensagem-da-api';
import { ESTILOS_DA_ENTRADA } from '../components/estilos-da-entrada';
import { LayoutDeEntrada } from '../components/layout-de-entrada';
import { cpfOuEmail } from '../utils/identificador';

/** Esqueci minha senha (`/esqueci-senha`, sem referência). */
@Component({
  selector: 'app-esqueci-senha-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    LayoutDeEntrada,
    Field,
    FieldControl,
    MascaraCpfOuEmail,
    KeyboardSafe,
  ],
  styles: ESTILOS_DA_ENTRADA,
  template: `
    <app-layout-de-entrada
      heading="Esqueci minha senha"
      texto="Enviamos ao e-mail do seu cadastro um link para criar uma nova senha."
    >
      @if (pedido()) {
        <div class="entrada__aviso entrada__aviso--ok" role="status">
          Se houver uma conta com e-mail, o link chega em instantes e vale por 1 hora. Sem e-mail no
          cadastro, peça um código na recepção.
        </div>
      } @else {
        <form appKeyboardSafe novalidate [formGroup]="form" (ngSubmit)="enviar()">
          <ui-field label="CPF ou e-mail" [error]="erroDoIdentificador() ?? undefined">
            <input
              uiFieldControl
              appCpfOuEmail
              enterkeyhint="send"
              class="entrada__campo"
              formControlName="identificador"
            />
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
            Enviar link
          </button>
        </form>
      }
      <ng-container ngProjectAs="[rodape]">
        <a class="entrada__secundario" routerLink="/entrar">Voltar para Entrar</a>
      </ng-container>
    </app-layout-de-entrada>
  `,
})
export class EsqueciSenhaPage {
  private readonly api = inject(CLIENTE_DA_API);

  protected readonly form = new FormGroup({
    identificador: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, cpfOuEmail],
    }),
  });

  protected readonly enviado = signal(false);
  protected readonly enviando = signal(false);
  protected readonly pedido = signal(false);
  protected readonly erro = signal<string | null>(null);

  private readonly eventos = toSignal(this.form.events, { initialValue: null });
  protected readonly erroDoIdentificador = computed(() => {
    this.eventos();
    return mensagemVisivel(this.form.controls.identificador, this.enviado());
  });

  protected enviar(): void {
    this.enviado.set(true);
    this.erro.set(null);
    if (this.form.invalid || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    const identificador = this.form.controls.identificador.value.trim();
    this.api.post('/api/auth/aluno/esqueci-senha', { identificador }).subscribe({
      next: () => this.pedido.set(true),
      error: (falha: unknown) => {
        this.enviando.set(false);
        this.erro.set(mensagemDoErro(falha));
      },
    });
  }
}

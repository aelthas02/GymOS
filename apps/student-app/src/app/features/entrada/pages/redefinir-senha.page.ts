import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { CampoDeSenha, KeyboardSafe, mensagemVisivel, Validadores } from '@gymos/shared-forms';
import { Field, FieldControl } from '@gymos/ui';
import { mensagemDoErro } from '../../../core/mensagem-da-api';
import { ESTILOS_DA_ENTRADA } from '../components/estilos-da-entrada';
import { LayoutDeEntrada } from '../components/layout-de-entrada';

const LINK_INVALIDO = 'Este link venceu ou já foi usado. Peça outro em "Esqueci minha senha".';

/** Nova senha pelo link do e-mail (`/redefinir-senha?token=`, sem referência). */
@Component({
  selector: 'app-redefinir-senha-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    LayoutDeEntrada,
    Field,
    FieldControl,
    CampoDeSenha,
    KeyboardSafe,
  ],
  styles: ESTILOS_DA_ENTRADA,
  template: `
    <app-layout-de-entrada heading="Criar nova senha" texto="Escolha a senha que vai usar no app.">
      @if (trocada()) {
        <div class="entrada__aviso entrada__aviso--ok" role="status">
          Senha criada. Entre com ela.
        </div>
      } @else if (!token) {
        <div class="entrada__aviso" role="alert">{{ linkInvalido }}</div>
      } @else {
        <form appKeyboardSafe novalidate [formGroup]="form" (ngSubmit)="salvar()">
          <ui-field
            label="Nova senha"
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
            Salvar senha
          </button>
        </form>
      }
      <ng-container ngProjectAs="[rodape]">
        <a class="entrada__secundario" routerLink="/entrar">Voltar para Entrar</a>
      </ng-container>
    </app-layout-de-entrada>
  `,
})
export class RedefinirSenhaPage {
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token') ?? '';
  protected readonly linkInvalido = LINK_INVALIDO;

  protected readonly form = new FormGroup({
    senha: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validadores.senhaForte],
    }),
  });

  protected readonly enviado = signal(false);
  protected readonly enviando = signal(false);
  protected readonly trocada = signal(false);
  protected readonly erro = signal<string | null>(null);

  private readonly eventos = toSignal(this.form.events, { initialValue: null });
  protected readonly erroDaSenha = computed(() => {
    this.eventos();
    return mensagemVisivel(this.form.controls.senha, this.enviado());
  });

  protected salvar(): void {
    this.enviado.set(true);
    this.erro.set(null);
    if (this.form.invalid || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.api
      .post('/api/auth/aluno/redefinir-senha', {
        token: this.token,
        senha: this.form.controls.senha.value,
      })
      .subscribe({
        next: () => this.trocada.set(true),
        error: (falha: unknown) => {
          this.enviando.set(false);
          this.erro.set(mensagemDoErro(falha, { 410: LINK_INVALIDO }));
        },
      });
  }
}

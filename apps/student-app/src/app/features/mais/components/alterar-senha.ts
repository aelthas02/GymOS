import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { CampoDeSenha, KeyboardSafe, mensagemVisivel, Validadores } from '@gymos/shared-forms';
import { Field, FieldControl } from '@gymos/ui';
import { firstValueFrom } from 'rxjs';
import { mensagemDoErro } from '../../../core/mensagem-da-api';
import { ModoDemo } from '../../../core/sessao/modo-demo';

const TROCA_RECUSADA = 'Não foi possível trocar a senha. Confira os dados e tente de novo.';
const TROCA_NA_DEMO =
  'Esta é a conta de teste da demonstração, usada por todos. A senha dela não pode ser trocada.';

/** No 400 a API explica em português (senha recusada ou igual à atual); o resto é genérico. */
function mensagemDaTroca(erro: unknown): string {
  if (erro instanceof HttpErrorResponse && erro.status === 400) {
    const texto = (erro.error as { message?: unknown } | null)?.message;
    return typeof texto === 'string' ? texto : TROCA_RECUSADA;
  }
  return mensagemDoErro(erro, { 403: TROCA_NA_DEMO });
}

/**
 * "Alterar senha" de Meus dados (E3): senha atual, nova e confirmação. Vale só para esta academia;
 * os outros aparelhos saem da conta. Na demo, só a explicação.
 */
@Component({
  selector: 'app-alterar-senha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, CampoDeSenha, KeyboardSafe, Field, FieldControl],
  styles: `
    :host {
      display: block;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-top: 8px;
    }
    .campo {
      box-sizing: border-box;
      width: 100%;
      height: 52px;
      padding: 0 16px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 16px var(--font);
    }
    .campo[aria-invalid='true'] {
      border-color: var(--badge-late-fg);
    }
    .mostrar {
      align-self: flex-start;
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--ink);
      font: var(--font-weight-semibold) 14px var(--font);
      text-decoration: underline;
      cursor: pointer;
    }
    .campo:focus-visible,
    .mostrar:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
  `,
  template: `
    <section class="cartao" aria-labelledby="alterar-senha-titulo">
      <div class="rotulo" id="alterar-senha-titulo">Alterar senha</div>
      @if (demo()) {
        <p class="recado apagado">{{ textoDaDemo }}</p>
      } @else {
        <form appKeyboardSafe novalidate [formGroup]="form" (ngSubmit)="trocar()">
          <ui-field label="Senha atual" [error]="erros().atual ?? undefined">
            <input
              uiFieldControl
              appSenha
              class="campo"
              formControlName="atual"
              [attr.type]="tipo()"
            />
          </ui-field>
          <ui-field
            label="Nova senha"
            hint="8 caracteres ou mais, com letras e números."
            [error]="erros().nova ?? undefined"
          >
            <input
              uiFieldControl
              appSenha="nova"
              class="campo"
              formControlName="nova"
              [attr.type]="tipo()"
            />
          </ui-field>
          <ui-field label="Confirmar nova senha" [error]="erros().confirmacao ?? undefined">
            <input
              uiFieldControl
              appSenha="nova"
              class="campo"
              formControlName="confirmacao"
              [attr.type]="tipo()"
            />
          </ui-field>
          <button
            type="button"
            class="mostrar"
            [attr.aria-pressed]="mostrando()"
            (click)="mostrando.set(!mostrando())"
          >
            {{ mostrando() ? 'Ocultar senhas' : 'Mostrar senhas' }}
          </button>
          @if (recado(); as recado) {
            <p class="recado" [class.recado--erro]="recado.erro" role="status">
              {{ recado.texto }}
            </p>
          }
          <p class="recado apagado">
            A nova senha vale para esta academia. Os outros aparelhos conectados saem da conta.
          </p>
          <button
            type="submit"
            class="botao botao--escuro"
            [disabled]="enviando()"
            [attr.aria-busy]="enviando()"
          >
            Trocar senha
          </button>
        </form>
      }
    </section>
  `,
})
export class AlterarSenha {
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly demo = inject(ModoDemo).ativo;
  protected readonly textoDaDemo = TROCA_NA_DEMO;

  protected readonly form = new FormGroup({
    atual: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    nova: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validadores.senhaForte],
    }),
    confirmacao: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected readonly mostrando = signal(false);
  protected readonly tipo = computed(() => (this.mostrando() ? 'text' : 'password'));
  protected readonly enviando = signal(false);
  protected readonly recado = signal<{ texto: string; erro: boolean } | null>(null);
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
      atual: mensagemVisivel(atual, enviado),
      nova: mensagemVisivel(nova, enviado),
      confirmacao: diferente ? 'As senhas não conferem.' : mensagemVisivel(confirmacao, enviado),
    };
  });

  protected async trocar(): Promise<void> {
    this.enviado.set(true);
    const { atual, nova, confirmacao } = this.form.getRawValue();
    if (this.form.invalid || nova !== confirmacao || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.recado.set(null);
    try {
      await firstValueFrom(
        this.api.post('/api/auth/aluno/senha', { senhaAtual: atual, novaSenha: nova }),
      );
      this.enviado.set(false);
      this.mostrando.set(false);
      this.form.reset();
      this.recado.set({ texto: 'Senha alterada.', erro: false });
    } catch (erro) {
      this.recado.set({ texto: mensagemDaTroca(erro), erro: true });
    } finally {
      this.enviando.set(false);
    }
  }
}

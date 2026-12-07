import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { catchError, map, of } from 'rxjs';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  CampoDeSenha,
  KeyboardSafe,
  MascaraCpfOuEmail,
  mensagemVisivel,
} from '@gymos/shared-forms';
import { type ConfiguracaoDeTutorial, Field, FieldControl } from '@gymos/ui';
import { mensagemDoErro } from '../../../core/mensagem-da-api';
import { AuthStore } from '../../../core/sessao/auth.store';
import { ESTILOS_DA_ENTRADA } from '../components/estilos-da-entrada';
import { LayoutDeEntrada } from '../components/layout-de-entrada';
import { destinoDepoisDaEntrada } from '../utils/destino';
import { cpfOuEmail } from '../utils/identificador';

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'identificador', numero: 1, texto: 'O CPF ou o e-mail do cadastro' },
    { alvo: 'senha', numero: 2, texto: 'A senha que você criou' },
    { alvo: 'codigo', numero: 3, texto: 'Primeiro acesso: use o código' },
  ],
};

/** Entrar no app (`/app/entrar`, `AlunoLogin.html`). */
@Component({
  selector: 'app-entrar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    LayoutDeEntrada,
    Field,
    FieldControl,
    MascaraCpfOuEmail,
    CampoDeSenha,
    KeyboardSafe,
  ],
  styles: ESTILOS_DA_ENTRADA,
  template: `
    <app-layout-de-entrada
      texto="Entre para ver seu treino, reservar aulas e cuidar do seu plano."
      [tutorial]="tutorial"
    >
      <form appKeyboardSafe novalidate [formGroup]="form" (ngSubmit)="entrar()">
        <ui-field
          label="CPF ou e-mail"
          data-tutorial="identificador"
          [error]="erroDoIdentificador() ?? undefined"
        >
          <input
            uiFieldControl
            appCpfOuEmail
            class="entrada__campo"
            formControlName="identificador"
          />
        </ui-field>
        <ui-field label="Senha" data-tutorial="senha" [error]="erroDaSenha() ?? undefined">
          <div class="entrada__senha">
            <input
              uiFieldControl
              appSenha
              class="entrada__campo"
              formControlName="senha"
              [attr.type]="mostrandoSenha() ? 'text' : 'password'"
            />
            @if (temSenha()) {
              <button
                type="button"
                class="entrada__mostrar"
                [attr.aria-pressed]="mostrandoSenha()"
                (click)="mostrandoSenha.set(!mostrandoSenha())"
              >
                {{ mostrandoSenha() ? 'Ocultar' : 'Mostrar' }}
              </button>
            }
          </div>
        </ui-field>
        @if (erro()) {
          <div class="entrada__aviso" role="alert">{{ erro() }}</div>
        }
        <button
          type="submit"
          class="entrada__botao"
          [disabled]="entrando()"
          [attr.aria-busy]="entrando()"
        >
          Entrar
        </button>
        <a class="entrada__link" routerLink="/esqueci-senha">Esqueci minha senha</a>
      </form>
      @if (demoDisponivel()) {
        <button
          type="button"
          class="entrada__secundario"
          [disabled]="entrando()"
          [attr.aria-busy]="entrando()"
          (click)="entrarNaDemo()"
        >
          Entrar com conta de teste
        </button>
      }
      <ng-container ngProjectAs="[rodape]">
        <div class="entrada__rodape">Primeiro acesso? Use o código que a recepção enviou.</div>
        <a
          class="entrada__secundario"
          data-tutorial="codigo"
          routerLink="/primeiro-acesso"
          queryParamsHandling="preserve"
        >
          Tenho um código
        </a>
      </ng-container>
    </app-layout-de-entrada>
  `,
})
export class EntrarPage {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);

  protected readonly form = new FormGroup({
    identificador: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, cpfOuEmail],
    }),
    senha: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected readonly tutorial = TUTORIAL;
  protected readonly mostrandoSenha = signal(false);
  protected readonly enviado = signal(false);
  protected readonly entrando = signal(false);
  protected readonly erro = signal<string | null>(null);

  private readonly eventos = toSignal(this.form.events, { initialValue: null });
  protected readonly erroDoIdentificador = computed(() => {
    this.eventos();
    return mensagemVisivel(this.form.controls.identificador, this.enviado());
  });
  protected readonly temSenha = computed(() => {
    this.eventos();
    return this.form.controls.senha.value !== '';
  });
  protected readonly erroDaSenha = computed(() => {
    this.eventos();
    return mensagemVisivel(this.form.controls.senha, this.enviado());
  });

  /** O botão da demonstração depende do servidor (DEMO_LOGIN_ENABLED), não do build. */
  protected readonly demoDisponivel = toSignal(
    inject(CLIENTE_DA_API)
      .get('/api/public/demo')
      .pipe(
        map((demo) => demo.entradaDisponivel),
        catchError(() => of(false)),
      ),
    { initialValue: false },
  );

  constructor() {
    // `?demo=1` (link "Aluno (app)" do acesso de teste do painel): entra sozinho na demo.
    const pediuDemo = this.rota.snapshot.queryParamMap.get('demo') === '1';
    effect(() => {
      if (pediuDemo && this.demoDisponivel()) {
        untracked(() => this.entrarNaDemo());
      }
    });
  }

  /** Entra como o aluno fictício da academia demo, sem senha. */
  protected entrarNaDemo(): void {
    if (this.entrando()) {
      return;
    }
    this.erro.set(null);
    this.entrando.set(true);
    this.auth.entrarNaDemo().subscribe({
      next: () => void this.router.navigateByUrl('/inicio'),
      error: (falha: unknown) => {
        this.entrando.set(false);
        this.erro.set(mensagemDoErro(falha, { 404: 'A demonstração não está disponível agora.' }));
      },
    });
  }

  protected entrar(): void {
    this.enviado.set(true);
    this.erro.set(null);
    if (this.form.invalid || this.entrando()) {
      return;
    }
    this.entrando.set(true);
    const { identificador, senha } = this.form.getRawValue();
    this.auth.entrar(identificador.trim(), senha).subscribe({
      next: () =>
        void this.router.navigateByUrl(
          destinoDepoisDaEntrada(this.rota.snapshot.queryParamMap.get('voltar')),
        ),
      error: (falha: unknown) => {
        this.entrando.set(false);
        // Mensagem única para conta inexistente ou senha errada: não revela se a conta existe.
        this.erro.set(mensagemDoErro(falha, { 401: 'CPF, e-mail ou senha incorretos.' }));
      },
    });
  }
}

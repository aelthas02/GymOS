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
import { environment } from '../../../../environments/environment';
import { AuthStore, type ResultadoDaEntrada } from '../../../core/sessao/auth.store';
import { CONTA_EM_DUAS_ACADEMIAS } from '../components/acesso-de-teste/conta-em-duas-academias';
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
      @if (contaEmDuasAcademias; as conta) {
        <!-- TEMPORÁRIO, REMOVER ANTES DA PRODUÇÃO (docs/acesso-de-teste.md). -->
        <button
          type="button"
          class="entrada__secundario"
          [disabled]="entrando()"
          (click)="entrarComo(conta.identificador, conta.senha)"
        >
          Aluno em 2 academias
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

  /** TEMPORÁRIO (docs/acesso-de-teste.md): o Lucas do seed, com cadastro na Ritmo e na Forja. */
  protected readonly contaEmDuasAcademias = environment.acessoDeTeste
    ? CONTA_EM_DUAS_ACADEMIAS
    : null;

  constructor() {
    // `?teste=duas-academias` (botão do acesso de teste do painel): entra como o Lucas.
    const conta = this.contaEmDuasAcademias;
    if (conta && this.rota.snapshot.queryParamMap.get('teste') === 'duas-academias') {
      queueMicrotask(() => this.entrarComo(conta.identificador, conta.senha));
    }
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
    const { identificador, senha } = this.form.getRawValue();
    this.entrarComo(identificador.trim(), senha);
  }

  /** O login normal (também o do botão de teste): 2+ academias levam à escolha. */
  protected entrarComo(identificador: string, senha: string): void {
    if (this.entrando()) {
      return;
    }
    this.erro.set(null);
    this.entrando.set(true);
    const voltar = this.rota.snapshot.queryParamMap.get('voltar');
    this.auth.entrar(identificador, senha).subscribe({
      next: (resultado: ResultadoDaEntrada) =>
        void (resultado === 'escolher'
          ? this.router.navigate(['/escolher-academia'], {
              queryParams: voltar ? { voltar } : {},
            })
          : this.router.navigateByUrl(destinoDepoisDaEntrada(voltar))),
      error: (falha: unknown) => {
        this.entrando.set(false);
        // Mensagem única para conta inexistente ou senha errada: não revela se a conta existe.
        this.erro.set(mensagemDoErro(falha, { 401: 'CPF, e-mail ou senha incorretos.' }));
      },
    });
  }
}

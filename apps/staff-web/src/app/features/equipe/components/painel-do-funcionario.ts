import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  CampoDeEmail,
  KeyboardSafe,
  MascaraTelefone,
  mensagemVisivel,
  Validadores,
} from '@gymos/shared-forms';
import { Button, Field, FieldControl, Select, type SelectOption } from '@gymos/ui';
import {
  CHAVE_SEM_ACESSO,
  type TipoDeAcesso,
} from '../../../core/tipos-de-acesso/tipos-de-acesso.api';
import type { ChaveDoCargo, DadosDoFuncionario, Funcionario } from '../models/equipe';
import { CARGOS } from '../utils/apresentacao';

/** Valor do seletor para "Sem acesso" quando a API não devolveu um tipo com esse nome. */
const SEM_ACESSO = '';

/**
 * Painel "Novo funcionário" / "Editar funcionário". O e-mail de login só aparece (e é exigido) quando o
 * tipo de acesso escolhido dá acesso ao sistema.
 */
@Component({
  selector: 'app-painel-do-funcionario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    Field,
    FieldControl,
    Select,
    Button,
    KeyboardSafe,
    MascaraTelefone,
    CampoDeEmail,
  ],
  styles: `
    :host {
      display: block;
    }
    section {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: var(--card-padding);
      border: 1px solid var(--accent);
      border-radius: var(--radius-card);
      background: var(--surface);
      box-sizing: border-box;
    }
    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: var(--font-weight-bold);
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .painel__campo {
      height: 44px;
      width: 100%;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
      box-sizing: border-box;
    }
    .painel__campo:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .painel__campo[aria-invalid='true'] {
      border-color: var(--badge-late-fg);
    }
    ui-select {
      min-width: 0;
    }
    .painel__nota {
      margin: 0;
      color: var(--muted);
      font-size: 12px;
      line-height: 1.4;
    }
    .painel__aviso {
      padding: 12px;
      border: 1px solid var(--state-error-border);
      border-radius: var(--radius-control);
      background: var(--badge-late-bg);
      color: var(--badge-late-fg);
      font-size: 13px;
      line-height: 1.5;
    }
    .painel__acoes {
      display: flex;
      gap: 10px;
    }
    .painel__acoes ui-button:first-child {
      flex: 1;
    }
  `,
  template: `
    <section aria-labelledby="painel-titulo" data-tutorial="painel">
      <h2 id="painel-titulo">{{ titulo() }}</h2>
      <form appKeyboardSafe novalidate [formGroup]="form" (ngSubmit)="enviar()">
        <ui-field label="Nome completo" [error]="erroDoNome() ?? undefined">
          <input
            uiFieldControl
            class="painel__campo"
            formControlName="nome"
            autocomplete="name"
            enterkeyhint="next"
          />
        </ui-field>
        <ui-field label="Cargo">
          <ui-select [options]="cargos" [value]="cargo()" (valueChange)="escolherCargo($event)" />
        </ui-field>
        @if (cargo() === 'outro') {
          <ui-field label="Nome do cargo" [error]="erroDaDescricao() ?? undefined">
            <input
              uiFieldControl
              class="painel__campo"
              formControlName="cargoDescricao"
              autocomplete="off"
              enterkeyhint="next"
            />
          </ui-field>
        }
        <ui-field label="Telefone">
          <input uiFieldControl class="painel__campo" appTelefone formControlName="telefone" />
        </ui-field>
        <ui-field label="Tipo de acesso ao sistema">
          <ui-select
            [options]="opcoesDeTipo()"
            [value]="tipoDeAcessoId()"
            (valueChange)="tipoDeAcessoId.set($event)"
          />
        </ui-field>
        @if (temAcesso()) {
          <ui-field label="E-mail de login" [error]="erroDoEmail() ?? undefined">
            <input uiFieldControl class="painel__campo" appEmail formControlName="email" />
          </ui-field>
        }
        <p class="painel__nota">
          Cargos sem acesso (limpeza, manutenção) ficam só no cadastro. O que cada tipo de acesso
          pode fazer é definido em Permissões.
        </p>
        @if (erroAoSalvar()) {
          <div class="painel__aviso" role="alert">{{ erroAoSalvar() }}</div>
        }
        <div class="painel__acoes">
          <ui-button type="submit" variant="accent" size="lg" [block]="true" [loading]="salvando()">
            Salvar funcionário
          </ui-button>
          <ui-button size="lg" variant="outline" (click)="cancelar.emit()">Cancelar</ui-button>
        </div>
      </form>
    </section>
  `,
})
export class PainelDoFuncionario {
  /** Funcionário em edição; `null` é um cadastro novo. */
  readonly funcionario = input<Funcionario | null>(null);
  /** Muda para limpar o formulário (por exemplo, depois de salvar um cadastro novo). */
  readonly reinicio = input(0);
  readonly tipos = input<readonly TipoDeAcesso[]>([]);
  readonly erroAoSalvar = input<string | null>(null);
  readonly salvando = input(false);

  readonly salvar = output<DadosDoFuncionario>();
  readonly cancelar = output<void>();

  protected readonly cargos = CARGOS;

  protected readonly form = new FormGroup({
    nome: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    cargoDescricao: new FormControl('', { nonNullable: true }),
    telefone: new FormControl<string | null>(null),
    email: new FormControl('', { nonNullable: true }),
  });
  protected readonly cargo = signal<ChaveDoCargo>('professor');
  protected readonly tipoDeAcessoId = signal(SEM_ACESSO);

  protected readonly titulo = computed(() =>
    this.funcionario() ? 'Editar funcionário' : 'Novo funcionário',
  );
  protected readonly opcoesDeTipo = computed<readonly SelectOption[]>(() => {
    const tipos = this.tipos();
    const opcoes = tipos.map((tipo) => ({ value: tipo.id, label: tipo.nome }));
    // O tipo de quem está em edição continua escolhível mesmo sem a lista de tipos.
    const atual = this.funcionario()?.tipoDeAcesso;
    if (atual && !tipos.some((tipo) => tipo.id === atual.id)) {
      opcoes.push({ value: atual.id, label: atual.nome });
    }
    // Sem o tipo "Sem acesso" na lista, a opção vazia o representa.
    return tipos.some((tipo) => tipo.chave === CHAVE_SEM_ACESSO)
      ? opcoes
      : [...opcoes, { value: SEM_ACESSO, label: 'Sem acesso' }];
  });
  /** Só um tipo que entra no painel pede e-mail de login. */
  protected readonly temAcesso = computed(() => {
    const id = this.tipoDeAcessoId();
    if (id === SEM_ACESSO) {
      return false;
    }
    return this.tipos().find((tipo) => tipo.id === id)?.chave !== CHAVE_SEM_ACESSO;
  });

  private readonly enviado = signal(false);
  private readonly eventos = toSignal(this.form.events, { initialValue: null });
  protected readonly erroDoNome = computed(() => this.erroDe('nome'));
  protected readonly erroDaDescricao = computed(() => this.erroDe('cargoDescricao'));
  protected readonly erroDoEmail = computed(() => this.erroDe('email'));

  constructor() {
    effect(() => {
      this.reinicio();
      const funcionario = this.funcionario();
      untracked(() => this.preencher(funcionario, this.tipos()));
    });
    // A lista pode chegar depois da digitação: só troca a opção vazia pelo "Sem acesso" dela.
    effect(() => {
      const tipos = this.tipos();
      untracked(() => {
        if (this.tipoDeAcessoId() === SEM_ACESSO) {
          this.tipoDeAcessoId.set(semAcesso(tipos));
        }
      });
    });
    // Os validadores dependem do cargo e do tipo escolhidos (que não são controles do formulário).
    effect(() => {
      const exigeEmail = this.temAcesso();
      const exigeDescricao = this.cargo() === 'outro';
      untracked(() => this.ajustarValidadores(exigeEmail, exigeDescricao));
    });
  }

  protected escolherCargo(valor: string): void {
    const cargo = CARGOS.find((item) => item.value === valor);
    if (cargo) {
      this.cargo.set(cargo.value);
    }
  }

  protected enviar(): void {
    this.enviado.set(true);
    if (this.form.invalid || this.salvando()) {
      return;
    }
    const { nome, cargoDescricao, telefone, email } = this.form.getRawValue();
    const tipoId = this.tipoDeAcessoId();
    const comAcesso = this.temAcesso();
    const emEdicao = this.funcionario();
    // Com o campo escondido, o que foi digitado nele não vai: vale o e-mail já cadastrado.
    const emailDeLogin = comAcesso ? email.trim() : (emEdicao?.email ?? '');
    this.salvar.emit({
      nome: nome.trim(),
      cargo: this.cargo(),
      cargoDescricao: this.cargo() === 'outro' ? cargoDescricao.trim() : null,
      telefone: telefone || null,
      email: emailDeLogin === '' ? null : emailDeLogin,
      tipoDeAcessoId: comAcesso ? tipoId : null,
      // A tela não edita o custo, mas a API zera o que não vier: reenvia o atual (Financeiro, T21).
      custoMensalCentavos: emEdicao?.custoMensalCentavos ?? 0,
    });
  }

  private erroDe(campo: 'nome' | 'cargoDescricao' | 'email'): string | null {
    this.eventos();
    return mensagemVisivel(this.form.controls[campo], this.enviado());
  }

  private ajustarValidadores(exigeEmail: boolean, exigeDescricao: boolean): void {
    const { email, cargoDescricao } = this.form.controls;
    email.setValidators(exigeEmail ? [Validators.required, Validadores.email] : []);
    cargoDescricao.setValidators(exigeDescricao ? [Validators.required] : []);
    email.updateValueAndValidity({ emitEvent: false });
    cargoDescricao.updateValueAndValidity({ emitEvent: false });
  }

  private preencher(funcionario: Funcionario | null, tipos: readonly TipoDeAcesso[]): void {
    this.enviado.set(false);
    this.form.reset({
      nome: funcionario?.nome ?? '',
      cargoDescricao: funcionario?.cargoDescricao ?? '',
      telefone: funcionario?.telefone ?? null,
      email: funcionario?.email ?? '',
    });
    this.cargo.set((funcionario?.cargo as ChaveDoCargo | undefined) ?? 'professor');
    this.tipoDeAcessoId.set(funcionario?.tipoDeAcesso?.id ?? semAcesso(tipos));
  }
}

function semAcesso(tipos: readonly TipoDeAcesso[]): string {
  return tipos.find((tipo) => tipo.chave === CHAVE_SEM_ACESSO)?.id ?? SEM_ACESSO;
}

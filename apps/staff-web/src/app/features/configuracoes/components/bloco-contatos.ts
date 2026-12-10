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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  CampoDeEmail,
  MascaraTelefone,
  PERMISSION_CHECKER,
  Validadores,
} from '@gymos/shared-forms';
import { Field, FieldControl, ToastService } from '@gymos/ui';
import { type Contatos, ContatosStore } from '../data-access/contatos.store';
import { mensagemDoCampo } from '../utils/formulario';
import { CartaoDoBloco } from './cartao-do-bloco';
import { ESTILOS_DOS_CAMPOS } from './estilos';

type Campo = keyof Contatos;

const SITE = /^https?:\/\/[^\s/$.?#][^\s]*$/i;
const INSTAGRAM = /^@?[A-Za-z0-9._]{1,30}$/;

/** Mensagens próprias dos campos validados por padrão (o `pattern` não tem texto bom). */
const TEXTO_DO_PADRAO: Partial<Record<Campo, string>> = {
  site: 'Use um endereço que comece com https://.',
  instagram: 'Use só o nome do perfil, como @suaacademia.',
};

/**
 * "Dados da academia" (E1): telefone, WhatsApp, e-mail, endereço, horário, site e Instagram, que a
 * Ajuda do app mostra. Mesma permissão da identidade visual (é a identidade da academia para o aluno).
 */
@Component({
  selector: 'app-bloco-contatos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ContatosStore],
  imports: [ReactiveFormsModule, CampoDeEmail, CartaoDoBloco, Field, FieldControl, MascaraTelefone],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      :host {
        display: block;
      }
      .contatos {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .area {
        box-sizing: border-box;
        width: 100%;
        min-height: 88px;
        padding: 10px 12px;
        border: 1px solid var(--border);
        border-radius: var(--radius-control);
        background: var(--surface);
        color: var(--ink);
        font: var(--font-weight-regular) 14px/1.5 var(--font);
        resize: vertical;
      }
      .area:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
      .area:disabled {
        background: color-mix(in srgb, var(--page) 70%, var(--divider));
      }
    `,
  ],
  template: `
    <app-cartao-do-bloco
      titulo="Dados da academia"
      subtitulo="Contatos que o aluno vê na Ajuda do app"
      [podeEditar]="podeEditar"
      [estado]="store.contatos.estado()"
      [salvando]="store.contatos.salvando()"
      [erroAoSalvar]="store.contatos.erroAoSalvar()"
      (salvar)="salvar()"
      (tentarDeNovo)="store.contatos.carregar()"
    >
      <div class="contatos" [formGroup]="form">
        <div class="campos">
          <ui-field label="Telefone" [error]="erros().telefone">
            <input uiFieldControl class="campo" appTelefone formControlName="telefone" />
          </ui-field>
          <ui-field label="WhatsApp" [error]="erros().whatsapp">
            <input uiFieldControl class="campo" appTelefone formControlName="whatsapp" />
          </ui-field>
          <ui-field label="E-mail" [error]="erros().email">
            <input uiFieldControl class="campo" appEmail formControlName="email" maxlength="254" />
          </ui-field>
        </div>
        <ui-field label="Endereço" [error]="erros().endereco">
          <input
            uiFieldControl
            class="campo"
            formControlName="endereco"
            maxlength="200"
            autocomplete="street-address"
            enterkeyhint="next"
          />
        </ui-field>
        <ui-field
          label="Horário de funcionamento"
          hint="Uma linha por período, como aparece no app."
          [error]="erros().horario"
        >
          <textarea
            uiFieldControl
            class="area"
            formControlName="horario"
            maxlength="300"
            rows="3"
          ></textarea>
        </ui-field>
        <div class="campos">
          <ui-field label="Site" [error]="erros().site">
            <input
              uiFieldControl
              class="campo"
              type="url"
              inputmode="url"
              formControlName="site"
              maxlength="300"
              placeholder="https://"
              enterkeyhint="next"
            />
          </ui-field>
          <ui-field label="Instagram" [error]="erros().instagram">
            <input
              uiFieldControl
              class="campo"
              formControlName="instagram"
              maxlength="31"
              placeholder="@suaacademia"
              autocapitalize="off"
              enterkeyhint="done"
            />
          </ui-field>
        </div>
        <p class="texto">Deixe em branco o que a academia não usa: o app mostra só o que tiver.</p>
      </div>
    </app-cartao-do-bloco>
  `,
})
export class BlocoContatos {
  protected readonly store = inject(ContatosStore);
  private readonly toast = inject(ToastService);

  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode(
    'configuracoes.identidade:editar',
  );

  protected readonly form = new FormGroup({
    telefone: new FormControl<string | null>(null, [Validadores.telefone()]),
    whatsapp: new FormControl<string | null>(null, [Validadores.telefone()]),
    email: new FormControl<string | null>(null, [Validadores.email]),
    endereco: new FormControl<string | null>(null, [Validators.maxLength(200)]),
    horario: new FormControl<string | null>(null, [Validators.maxLength(300)]),
    site: new FormControl<string | null>(null, [Validators.pattern(SITE)]),
    instagram: new FormControl<string | null>(null, [Validators.pattern(INSTAGRAM)]),
  });

  private readonly enviado = signal(false);
  private readonly eventos = toSignal(this.form.events, { initialValue: null });

  protected readonly erros = computed(() => {
    this.eventos();
    const enviado = this.enviado();
    const erro = (campo: Campo): string | undefined => {
      const controle = this.form.controls[campo];
      const proprio = TEXTO_DO_PADRAO[campo];
      if (proprio && controle.hasError('pattern') && (enviado || controle.touched)) {
        return proprio;
      }
      return mensagemDoCampo(controle, enviado);
    };
    return {
      telefone: erro('telefone'),
      whatsapp: erro('whatsapp'),
      email: erro('email'),
      endereco: erro('endereco'),
      horario: erro('horario'),
      site: erro('site'),
      instagram: erro('instagram'),
    };
  });

  constructor() {
    effect(() => {
      const dados = this.store.contatos.dados();
      if (dados) {
        untracked(() => this.preencher(dados));
      }
    });
    this.store.contatos.carregar();
  }

  protected salvar(): void {
    this.enviado.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const valor = this.form.getRawValue();
    const texto = (campo: string | null): string | null => campo?.trim() || null;
    this.store.salvar(
      {
        telefone: texto(valor.telefone),
        whatsapp: texto(valor.whatsapp),
        email: texto(valor.email),
        endereco: texto(valor.endereco),
        horario: texto(valor.horario),
        site: texto(valor.site),
        instagram: texto(valor.instagram)?.replace(/^@/, '') ?? null,
      },
      () => this.toast.show({ message: 'Dados da academia salvos.', tone: 'success' }),
    );
  }

  private preencher(dados: Contatos): void {
    this.enviado.set(false);
    this.form.reset({ ...dados, instagram: dados.instagram ? `@${dados.instagram}` : null });
    if (!this.podeEditar) {
      this.form.disable();
    }
  }
}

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
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import {
  Button,
  ColorPicker,
  Field,
  FieldControl,
  hexToRgb,
  PhonePreview,
  type PhonePreviewData,
  ToastService,
  tokens,
} from '@gymos/ui';
import { type Identidade, IdentidadeStore } from '../data-access/identidade.store';
import { CORES_SUGERIDAS } from '../utils/apresentacao';
import { mensagemDoCampo } from '../utils/formulario';
import { CartaoDoBloco } from './cartao-do-bloco';
import { ESTILOS_DOS_CAMPOS } from './estilos';

/** "Identidade visual do app": nome, cor e logotipo, com a prévia do que o aluno vê. */
@Component({
  selector: 'app-bloco-identidade',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [IdentidadeStore],
  imports: [
    ReactiveFormsModule,
    Button,
    CartaoDoBloco,
    ColorPicker,
    Field,
    FieldControl,
    PhonePreview,
  ],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      :host {
        display: block;
      }
      .identidade {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        align-items: flex-start;
      }
      .identidade__dados {
        display: flex;
        flex: 1 1 200px;
        flex-direction: column;
        gap: 14px;
        min-width: 0;
      }
      .identidade__cores {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .identidade__cor {
        width: 36px;
        height: 36px;
        padding: 0;
        border: 0;
        border-radius: var(--radius-control);
        cursor: pointer;
      }
      .identidade__cor[aria-pressed='true'] {
        outline: 3px solid var(--ink);
        outline-offset: 2px;
      }
      .identidade__cor:focus-visible {
        outline: 3px solid var(--accent-text);
        outline-offset: 2px;
      }
      .identidade__cor:disabled {
        cursor: not-allowed;
      }
      .identidade__seletor {
        box-sizing: border-box;
        flex: none;
        width: 250px;
        max-width: 100%;
        padding: 14px;
        border: 1px solid var(--border);
        border-radius: 14px;
      }
      :host ::ng-deep ui-phone-preview .ui-app__acao--primaria {
        border-width: 0;
      }
      :host ::ng-deep ui-color-picker .ui-color__hex {
        width: 96px;
      }
      .identidade__rgb {
        margin-top: 8px;
        color: var(--muted);
        font-size: 12px;
      }
    `,
  ],
  template: `
    <app-cartao-do-bloco
      titulo="Identidade visual do app"
      subtitulo="Cores, nome e logotipo que o aluno vê"
      [podeEditar]="podeEditar"
      [estado]="store.identidade.estado()"
      [salvando]="store.identidade.salvando()"
      [erroAoSalvar]="store.identidade.erroAoSalvar()"
      (salvar)="salvar()"
      (tentarDeNovo)="store.identidade.carregar()"
    >
      <div class="identidade" [formGroup]="form">
        <div class="identidade__dados">
          <ui-field label="Nome no app" [error]="erroDoNome()">
            <input
              uiFieldControl
              class="campo"
              formControlName="nome"
              maxlength="80"
              autocomplete="organization"
              enterkeyhint="done"
            />
          </ui-field>
          <div>
            <div class="rotulo" id="cores-sugeridas">Cores sugeridas</div>
            <div class="identidade__cores" role="group" aria-labelledby="cores-sugeridas">
              @for (sugestao of sugestoes; track sugestao) {
                <button
                  type="button"
                  class="identidade__cor"
                  [style.background-color]="sugestao"
                  [attr.aria-label]="'Cor ' + sugestao"
                  [attr.aria-pressed]="sugestao === cor()"
                  [disabled]="!podeEditar"
                  (click)="cor.set(sugestao)"
                ></button>
              }
            </div>
          </div>
          @if (podeEditar) {
            <div>
              <ui-button variant="outline" (click)="avisarSobreLogotipo()">
                Enviar logotipo
              </ui-button>
            </div>
          }
          <div>
            <div class="rotulo">Prévia no app do aluno</div>
            <ui-phone-preview [preview]="previa()" [accent]="cor()" />
          </div>
        </div>
        @if (podeEditar) {
          <div class="identidade__seletor">
            <ui-color-picker label="Escolher cor" variant="canais" [(value)]="cor" />
            <div class="identidade__rgb">Valor RGB: {{ textoRgb() }}</div>
          </div>
        }
      </div>
    </app-cartao-do-bloco>
  `,
})
export class BlocoIdentidade {
  protected readonly store = inject(IdentidadeStore);
  private readonly toast = inject(ToastService);

  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode(
    'configuracoes.identidade:editar',
  );
  protected readonly sugestoes = CORES_SUGERIDAS;

  protected readonly form = new FormGroup({
    nome: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(80)],
    }),
  });
  protected readonly cor = signal<string>(tokens.accent);

  private readonly enviado = signal(false);
  private readonly eventos = toSignal(this.form.events, { initialValue: null });
  private readonly nome = toSignal(this.form.controls.nome.valueChanges, { initialValue: '' });

  protected readonly erroDoNome = computed(() => {
    this.eventos();
    return mensagemDoCampo(this.form.controls.nome, this.enviado());
  });
  protected readonly textoRgb = computed(() => {
    const { r, g, b } = hexToRgb(this.cor());
    // eslint-disable-next-line gymos/no-hardcoded-color -- é o texto "Valor RGB" da tela, não uma cor.
    return `rgb(${r}, ${g}, ${b})`;
  });
  protected readonly previa = computed<PhonePreviewData>(() => ({
    kind: 'app',
    appName: this.nome(),
    greeting: 'Olá, Paulo',
    highlightLabel: 'Treino de hoje:',
    highlight: 'B, costas e bíceps',
    primaryAction: 'Iniciar treino',
    secondaryAction: 'Ver aulas',
  }));

  constructor() {
    effect(() => {
      const dados = this.store.identidade.dados();
      if (dados) {
        untracked(() => this.preencher(dados));
      }
    });
    this.store.identidade.carregar();
  }

  protected avisarSobreLogotipo(): void {
    this.toast.show({ message: 'O envio de logotipo ainda não está disponível.', tone: 'info' });
  }

  protected salvar(): void {
    this.enviado.set(true);
    const nome = this.form.controls.nome.value.trim();
    const atual = this.store.identidade.dados();
    if (this.form.invalid || nome === '' || !atual) {
      return;
    }
    this.store.salvar({ nome, corDestaque: this.cor(), logotipoUrl: atual.logotipoUrl }, () =>
      this.toast.show({ message: 'Identidade visual salva.', tone: 'success' }),
    );
  }

  private preencher({ nome, corDestaque }: Identidade): void {
    this.enviado.set(false);
    this.form.reset({ nome });
    this.cor.set(corDestaque.toUpperCase());
    if (!this.podeEditar) {
      this.form.disable();
    }
  }
}

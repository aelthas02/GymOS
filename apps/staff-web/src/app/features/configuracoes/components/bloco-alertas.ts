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
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { OnlyNumbers, PERMISSION_CHECKER } from '@gymos/shared-forms';
import {
  Chips,
  type ChipOption,
  ErrorState,
  Field,
  FieldControl,
  Select,
  Skeleton,
  ToastService,
} from '@gymos/ui';
import { AlertasStore, type ConfiguracaoDosAlertas } from '../data-access/alertas.store';
import { opcoesDeVerificacao } from '../utils/apresentacao';
import { inteiroEntre, mensagemDoCampo } from '../utils/formulario';
import { CartaoDoBloco } from './cartao-do-bloco';
import { ESTILOS_DOS_CAMPOS } from './estilos';
import { LinhaComChave } from './linha-com-chave';

type Destinatario = ConfiguracaoDosAlertas['destinatarios'][number];

const DIAS_SUGERIDOS: readonly ChipOption[] = [3, 5, 7, 10, 14, 21].map((dias) => ({
  value: String(dias),
  label: `${dias} dias`,
}));

const SIM_OU_NAO = [
  { value: 'sim', label: 'Sim' },
  { value: 'nao', label: 'Não' },
];

const campoNumerico = (minimo: number, maximo: number) =>
  new FormControl('', { nonNullable: true, validators: [inteiroEntre(minimo, maximo)] });

/** "Alertas de frequência": a regra, quem recebe e quantos alunos seriam alertados hoje. */
@Component({
  selector: 'app-bloco-alertas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AlertasStore],
  imports: [
    ReactiveFormsModule,
    CartaoDoBloco,
    Chips,
    ErrorState,
    Field,
    FieldControl,
    LinhaComChave,
    OnlyNumbers,
    Select,
    Skeleton,
  ],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      :host {
        display: block;
      }
      .alertas {
        display: flex;
        flex-wrap: wrap;
        gap: 24px;
        align-items: flex-start;
      }
      .alertas__regra {
        display: flex;
        flex: 1.3 1 420px;
        flex-direction: column;
        gap: 16px;
        min-width: 0;
      }
      .alertas__lado {
        display: flex;
        flex: 1 1 320px;
        flex-direction: column;
        gap: 14px;
        min-width: 0;
      }
      .alertas__dias {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
      }
      .alertas__outro {
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--muted);
        font-size: 13px;
      }
      .alertas__outro input {
        width: 70px;
        height: 44px;
        padding: 0;
        text-align: center;
        font-weight: var(--font-weight-semibold);
      }
      ui-select {
        min-width: 0;
      }
      .alertas__erro {
        margin-top: 6px;
        color: var(--badge-late-fg);
        font-size: 12px;
        font-weight: var(--font-weight-semibold);
      }
      .previa {
        padding: 14px;
        border-radius: 12px;
        background: var(--badge-soon-bg);
        color: var(--badge-soon-fg);
        font-size: 12px;
      }
      .previa__titulo {
        font-size: 13px;
        font-weight: var(--font-weight-semibold);
      }
      .previa__total {
        font-size: 30px;
        font-weight: var(--font-weight-bold);
      }
      .previa__nota {
        margin-top: 6px;
        font-weight: var(--font-weight-semibold);
      }
      :host ::ng-deep ui-chips .ui-chip {
        min-height: 37px;
        font-size: 14px;
      }
      :host ::ng-deep ui-chips .ui-chip--on {
        min-height: 35px;
        border-width: 0;
      }
      .alertas__lado .rotulo {
        margin-bottom: 0;
      }
    `,
  ],
  template: `
    <app-cartao-do-bloco
      titulo="Alertas de frequência"
      subtitulo="Avisa quando um aluno começa a se afastar"
      [podeEditar]="podeEditar"
      [estado]="store.configuracao.estado()"
      [salvando]="store.configuracao.salvando()"
      [erroAoSalvar]="store.configuracao.erroAoSalvar()"
      (salvar)="salvar()"
      (tentarDeNovo)="store.carregar()"
    >
      <div class="alertas" [formGroup]="form">
        <div class="alertas__regra">
          <div>
            <div class="rotulo">Alertar quando o aluno ficar sem treinar por</div>
            <div class="alertas__dias">
              <ui-chips
                label="Dias sem treinar"
                [options]="diasSugeridos"
                [multiple]="false"
                [values]="diasEscolhidos()"
                (valuesChange)="escolherDias($event)"
              />
              <label class="alertas__outro">
                ou outro valor
                <input
                  class="campo"
                  formControlName="diasSemTreinar"
                  appOnlyNumbers
                  inputmode="numeric"
                  autocomplete="off"
                  enterkeyhint="next"
                  [attr.aria-invalid]="erros().dias ? 'true' : null"
                />
              </label>
            </div>
            @if (erros().dias) {
              <div class="alertas__erro" role="alert">{{ erros().dias }}</div>
            }
          </div>
          <div class="campos">
            <ui-field label="Alerta urgente após (dias)" [error]="erros().urgente">
              <input
                uiFieldControl
                class="campo"
                formControlName="urgenteAposDias"
                appOnlyNumbers
                inputmode="numeric"
                autocomplete="off"
                enterkeyhint="next"
              />
            </ui-field>
            <ui-field label="Queda de frequência (%)" [error]="erros().queda">
              <input
                uiFieldControl
                class="campo"
                formControlName="quedaPercentual"
                appOnlyNumbers
                inputmode="numeric"
                autocomplete="off"
                enterkeyhint="done"
              />
            </ui-field>
          </div>
          <p class="texto">
            O alerta comum avisa quem passou do prazo sem treinar. O urgente marca o aluno em risco
            de cancelar. A queda de frequência compara as últimas 4 semanas com as 4 anteriores.
          </p>
          <div class="campos">
            <ui-field label="Ignorar alunos de férias ou trancados">
              <ui-select
                [options]="simOuNao"
                [value]="ignorar() ? 'sim' : 'nao'"
                [disabled]="!podeEditar"
                (valueChange)="ignorar.set($event === 'sim')"
              />
            </ui-field>
            <ui-field label="Verificar a cada">
              <ui-select [options]="verificacoes()" [(value)]="hora" [disabled]="!podeEditar" />
            </ui-field>
          </div>
        </div>
        <div class="alertas__lado">
          @switch (store.previa.estado()) {
            @case ('carregando') {
              <ui-skeleton height="96px" />
            }
            @case ('pronto') {
              <div class="previa" aria-live="polite">
                <div class="previa__titulo">{{ resumo().titulo }}</div>
                <div class="previa__total">{{ resumo().total }}</div>
                <div>{{ resumo().niveis }}</div>
                @if (regraAlterada()) {
                  <div class="previa__nota">A prévia usa a regra salva. Salve para recalcular.</div>
                }
              </div>
            }
            @default {
              <ui-error-state
                heading="Não foi possível calcular a prévia"
                description="Confira a conexão e tente de novo."
                (retry)="store.previa.carregar()"
              />
            }
          }
          <div>
            <div class="rotulo">Quem recebe o alerta</div>
            @for (item of destinatarios; track item.valor) {
              <app-linha-com-chave
                [titulo]="item.titulo"
                [descricao]="item.descricao"
                [desabilitada]="!podeEditar"
                [ligada]="recebe()[item.valor]"
                (ligadaChange)="marcar(item.valor, $event)"
              />
            }
            <app-linha-com-chave
              titulo="Mensagem automática ao aluno"
              descricao="Modelo do módulo Marketing, só para quem aceitou receber"
              [desabilitada]="!podeEditar"
              [(ligada)]="mensagemAoAluno"
            />
          </div>
        </div>
      </div>
    </app-cartao-do-bloco>
  `,
})
export class BlocoAlertas {
  protected readonly store = inject(AlertasStore);
  private readonly toast = inject(ToastService);

  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode('configuracoes.alertas:editar');
  protected readonly diasSugeridos = DIAS_SUGERIDOS;
  protected readonly simOuNao = SIM_OU_NAO;
  protected readonly destinatarios: readonly {
    valor: Destinatario;
    titulo: string;
    descricao: string;
  }[] = [
    { valor: 'professor', titulo: 'Professor do aluno', descricao: 'No painel de Alunos' },
    { valor: 'recepcao', titulo: 'Recepção', descricao: 'Na tela de Recepção' },
    { valor: 'gerencia', titulo: 'Gerência', descricao: 'Resumo diário no Início' },
  ];

  protected readonly form = new FormGroup({
    diasSemTreinar: campoNumerico(1, 365),
    urgenteAposDias: campoNumerico(1, 365),
    quedaPercentual: campoNumerico(1, 100),
  });
  protected readonly ignorar = signal(true);
  protected readonly hora = signal('');
  protected readonly mensagemAoAluno = signal(false);
  protected readonly recebe = signal<Record<Destinatario, boolean>>({
    professor: false,
    recepcao: false,
    gerencia: false,
  });

  private readonly enviado = signal(false);
  private readonly eventos = toSignal(this.form.events, { initialValue: null });
  private readonly regra = computed(() => {
    this.eventos();
    return this.form.getRawValue();
  });

  protected readonly diasEscolhidos = computed(() => [this.regra().diasSemTreinar]);
  protected readonly verificacoes = computed(() =>
    opcoesDeVerificacao(this.store.configuracao.dados()?.horaDaVerificacao ?? ''),
  );
  protected readonly erros = computed(() => {
    const { diasSemTreinar, urgenteAposDias } = this.regra();
    const enviado = this.enviado();
    const controles = this.form.controls;
    const urgente = mensagemDoCampo(controles.urgenteAposDias, enviado);
    const antecipado = enviado && Number(urgenteAposDias) < Number(diasSemTreinar);
    return {
      dias: mensagemDoCampo(controles.diasSemTreinar, enviado),
      urgente:
        urgente ?? (antecipado ? 'O alerta urgente não pode vir antes do comum.' : undefined),
      queda: mensagemDoCampo(controles.quedaPercentual, enviado),
    };
  });
  /** A API calcula a prévia com a regra salva: avisa quando o que está na tela é diferente. */
  protected readonly regraAlterada = computed(() => {
    const salva = this.store.configuracao.dados();
    const { diasSemTreinar, urgenteAposDias, quedaPercentual } = this.regra();
    return (
      salva !== null &&
      (diasSemTreinar !== String(salva.diasSemTreinar) ||
        urgenteAposDias !== String(salva.urgenteAposDias) ||
        quedaPercentual !== String(salva.quedaPercentual) ||
        this.ignorar() !== salva.ignorarFeriasETrancados)
    );
  });
  protected readonly resumo = computed(() => {
    const previa = this.store.previa.dados();
    const total = previa?.total ?? 0;
    return {
      titulo: this.regraAlterada()
        ? 'Com a regra salva, hoje seriam alertados'
        : 'Com esta regra, hoje seriam alertados',
      total: total === 1 ? '1 aluno' : `${total} alunos`,
      niveis: `${previa?.urgentes ?? 0} em nível urgente · ${previa?.comuns ?? 0} em nível comum`,
    };
  });

  constructor() {
    effect(() => {
      const dados = this.store.configuracao.dados();
      if (dados) {
        untracked(() => this.preencher(dados));
      }
    });
    this.store.carregar();
  }

  protected escolherDias([dias]: readonly string[]): void {
    if (dias && this.podeEditar) {
      this.form.controls.diasSemTreinar.setValue(dias);
    }
  }

  protected marcar(destinatario: Destinatario, ligado: boolean): void {
    this.recebe.update((atual) => ({ ...atual, [destinatario]: ligado }));
  }

  protected salvar(): void {
    this.enviado.set(true);
    if (this.form.invalid || this.erros().urgente) {
      return;
    }
    const { diasSemTreinar, urgenteAposDias, quedaPercentual } = this.form.getRawValue();
    const recebe = this.recebe();
    this.store.salvar(
      {
        diasSemTreinar: Number(diasSemTreinar),
        urgenteAposDias: Number(urgenteAposDias),
        quedaPercentual: Number(quedaPercentual),
        ignorarFeriasETrancados: this.ignorar(),
        horaDaVerificacao: this.hora(),
        destinatarios: this.destinatarios.map((item) => item.valor).filter((v) => recebe[v]),
        mensagemAoAluno: this.mensagemAoAluno(),
      },
      () => this.toast.show({ message: 'Alertas de frequência salvos.', tone: 'success' }),
    );
  }

  private preencher(dados: ConfiguracaoDosAlertas): void {
    this.enviado.set(false);
    this.ignorar.set(dados.ignorarFeriasETrancados);
    this.hora.set(dados.horaDaVerificacao);
    this.mensagemAoAluno.set(dados.mensagemAoAluno);
    this.recebe.set({
      professor: dados.destinatarios.includes('professor'),
      recepcao: dados.destinatarios.includes('recepcao'),
      gerencia: dados.destinatarios.includes('gerencia'),
    });
    this.form.reset({
      diasSemTreinar: String(dados.diasSemTreinar),
      urgenteAposDias: String(dados.urgenteAposDias),
      quedaPercentual: String(dados.quedaPercentual),
    });
    if (!this.podeEditar) {
      this.form.disable();
    }
  }
}

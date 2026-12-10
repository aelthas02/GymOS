import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { KeyboardSafe, PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Kpi,
  NoPermissionState,
  PageHeader,
  Select,
  type SelectOption,
  Skeleton,
  Table,
  TableCell,
  type TableColumn,
  ToastService,
  Toggle,
  TutorialOverlay,
} from '@gymos/ui';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { AbasDaSaude } from '../components/abas-da-saude';
import { GavetaDaAvaliacao } from '../components/gaveta-da-avaliacao';
import { AvaliacoesStore, type PesoEAltura } from '../data-access/saude.store';
import type {
  AlunoEncontrado,
  AvaliacaoAberta,
  CampoDeMedida,
  NovaAvaliacao,
} from '../models/saude';
import {
  comUmaCasa,
  comUnidade,
  lerDecimos,
  lerInteiro,
  NOME_DO_CAMPO,
  textoDaSituacao,
  tomDaSituacao,
} from '../utils/apresentacao';
import { ESTILOS_DA_CHAVE, ESTILOS_DA_SAUDE, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import { TUTORIAL_AVALIACOES } from '../utils/tutorial';

// Como em SaudeAvaliacoes.html.
const COLUNAS: readonly TableColumn[] = [
  { key: 'aluno', label: 'Aluno', width: '1.3fr' },
  { key: 'data', label: 'Avaliação', width: '95px' },
  { key: 'peso', label: 'Peso', width: '80px', align: 'end' },
  { key: 'gordura', label: 'Gordura', width: '70px', align: 'end' },
  { key: 'situacao', label: 'Situação', width: '125px' },
  { key: 'acoes', label: '', width: '60px' },
];

type Texto = Record<CampoDeMedida | 'restricoes', string>;

const FORMULARIO_VAZIO: Texto = {
  peso: '',
  altura: '',
  gordura: '',
  massaMagra: '',
  cintura: '',
  quadril: '',
  braco: '',
  restricoes: '',
};

/** Campo do formulário → campo do corpo da API. */
const CHAVE_NA_API = {
  peso: 'pesoDecimos',
  altura: 'alturaCm',
  gordura: 'gorduraDecimos',
  massaMagra: 'massaMagraDecimos',
  cintura: 'cinturaDecimos',
  quadril: 'quadrilDecimos',
  braco: 'bracoDecimos',
} as const satisfies Record<CampoDeMedida, keyof NovaAvaliacao>;

const CAMPOS = Object.keys(CHAVE_NA_API) as CampoDeMedida[];

interface CampoDaTela {
  campo: CampoDeMedida;
  rotulo: string;
  /** `flex-basis` do campo na referência. */
  base: number;
}

const medida = (campo: CampoDeMedida, rotulo: string, base: number): CampoDaTela => ({
  campo,
  rotulo,
  base,
});

const COMPOSICAO: readonly CampoDaTela[] = [
  medida('gordura', 'Gordura (%)', 100),
  medida('massaMagra', 'Massa magra (kg)', 110),
];

const CIRCUNFERENCIAS: readonly CampoDaTela[] = [
  medida('cintura', 'Cintura (cm)', 90),
  medida('quadril', 'Quadril (cm)', 90),
  medida('braco', 'Braço (cm)', 80),
];

/** Avaliações físicas (`/saude/avaliacoes`, `SaudeAvaliacoes.html`). */
@Component({
  selector: 'app-avaliacoes-fisicas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AvaliacoesStore],
  imports: [
    KeyboardSafe,
    Permission,
    PageHeader,
    Button,
    Badge,
    Avatar,
    Kpi,
    Select,
    Toggle,
    Table,
    TableCell,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDaSaude,
    GavetaDaAvaliacao,
  ],
  styles: [
    ESTILOS_DA_SAUDE,
    ESTILOS_DOS_CONTROLES,
    ESTILOS_DA_CHAVE,
    `
      :host {
        /* Com o teclado aberto, o último campo ainda consegue rolar até o centro. */
        padding-bottom: var(--teclado-altura, 0px);
      }
      .indicadores {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
      }
      .indicadores ui-kpi {
        flex: 1 1 200px;
        min-width: 0;
      }
      :host ::ng-deep .indicadores .ui-kpi__value {
        font-size: 28px;
      }
      :host ::ng-deep .indicadores .ui-kpi__legend {
        margin-top: 2px;
      }
      :host ::ng-deep .indicadores .ruim .ui-kpi__value {
        color: var(--badge-late-fg);
      }
      .colunas {
        display: flex;
        flex-wrap: wrap;
        gap: 20px;
        align-items: flex-start;
      }
      .lista {
        flex: 1 1 560px;
        min-width: 0;
        overflow: hidden;
        border: 1px solid var(--border);
        border-radius: var(--radius-card);
        background: var(--surface);
      }
      .lista__topo {
        padding: 18px 20px 8px;
      }
      :host ::ng-deep .lista ui-table {
        --ui-table-gap: 10px;
        border: 0;
        border-radius: 0;
      }
      :host ::ng-deep .lista ui-button button {
        min-height: 34px;
        padding: 0 12px;
      }
      .aluno {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .mais {
        padding: 12px 16px;
        border-top: 1px solid var(--divider);
      }
      .formulario {
        flex: 0 1 310px;
        border-color: var(--mod-saude);
      }
      .formulario .titulo {
        margin-bottom: 12px;
      }
      .campos {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .linha-de-campos {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
      }
      .rotulado {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
      }
      .rotulado > label,
      .rotulo {
        font-size: 13px;
        font-weight: var(--font-weight-semibold);
      }
      .encontrados {
        display: flex;
        flex-direction: column;
        margin: 0;
        padding: 4px 0;
        border: 1px solid var(--border);
        border-radius: var(--radius-control);
        list-style: none;
      }
      .encontrados button {
        width: 100%;
        min-height: 40px;
        padding: 0 12px;
        border: 0;
        background: none;
        color: var(--ink);
        font: var(--font-weight-regular) 14px var(--font);
        text-align: left;
        cursor: pointer;
      }
      .encontrados button:hover,
      .encontrados button:focus-visible {
        background: var(--page);
      }
      .chave {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        font-size: 14px;
      }
      .botoes {
        display: flex;
        gap: 10px;
      }
      .botoes ui-button:first-child {
        flex: 1;
      }
      :host ::ng-deep .botoes ui-button:first-child button {
        flex: 1;
      }
      :host ::ng-deep .botoes ui-button button {
        min-height: 44px;
      }
    `,
  ],
  template: `
    <ui-page-header
      data-tutorial="nova"
      heading="Saúde"
      subtitle="Avaliações, medidas e restrições dos alunos."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button *appPermission="'saude:criar'" actions size="lg" (click)="nova()">
        Nova avaliação
      </ui-button>
    </ui-page-header>

    <app-abas-da-saude data-tutorial="abas" />

    @switch (estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          @for (linha of linhasDeEspera; track linha) {
            <ui-skeleton height="88px" />
          }
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar as avaliações"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        @if (indicadores(); as kpis) {
          <div class="indicadores" data-tutorial="indicadores">
            <ui-kpi label="Avaliações no mês" [value]="kpis.noMes" [legend]="kpis.meta" />
            <ui-kpi class="ruim" label="A refazer" [value]="kpis.aRefazer" [legend]="kpis.prazo" />
            <ui-kpi
              label="Com restrição"
              [value]="kpis.comRestricao"
              legend="Lesão ou condição de saúde"
            />
            <ui-kpi label="Sem avaliação" [value]="kpis.semAvaliacao" legend="Alunos novos" />
          </div>
        }

        <div class="colunas">
          <section class="lista" data-tutorial="recentes" aria-labelledby="titulo-das-recentes">
            <div class="lista__topo">
              <h2 class="titulo" id="titulo-das-recentes">Avaliações recentes</h2>
              <p class="subtitulo">{{ frequencia() }}</p>
            </div>
            @if (linhas().length === 0) {
              <ui-empty-state
                heading="Nenhuma avaliação ainda"
                description="Registre a primeira avaliação física de um aluno."
                [icon]="true"
              >
                <ui-button *appPermission="'saude:criar'" actions (click)="nova()">
                  Nova avaliação
                </ui-button>
              </ui-empty-state>
            } @else {
              <ui-table
                label="Avaliações recentes"
                minWidth="560px"
                [columns]="colunas"
                [rows]="linhas()"
              >
                <ng-template uiTableCell="aluno" let-linha>
                  <span class="aluno">
                    <ui-avatar [name]="linha.aluno" [size]="34" [decorative]="true" />
                    <b>{{ linha.aluno }}</b>
                  </span>
                </ng-template>
                <ng-template uiTableCell="situacao" let-linha>
                  <ui-badge [variant]="linha.tom">{{ linha.situacao }}</ui-badge>
                </ng-template>
                <ng-template uiTableCell="acoes" let-linha>
                  <ui-button variant="outline" size="sm" (click)="ver(linha.id)">Ver</ui-button>
                </ng-template>
              </ui-table>
              @if (store.proximoCursor()) {
                <div class="mais">
                  <ui-button variant="outline" (click)="store.carregarMais()">Ver mais</ui-button>
                </div>
              }
            }
          </section>

          @if (podeRegistrar) {
            <section
              class="cartao formulario"
              data-tutorial="formulario"
              aria-labelledby="titulo-do-formulario"
              appKeyboardSafe
            >
              <h2 class="titulo" id="titulo-do-formulario">Nova avaliação</h2>
              <form class="campos" novalidate (submit)="salvar($event)">
                <div class="rotulado">
                  <label for="avaliacao-aluno">Aluno</label>
                  <input
                    #campoDoAluno
                    id="avaliacao-aluno"
                    class="campo"
                    type="search"
                    inputmode="search"
                    autocomplete="off"
                    enterkeyhint="next"
                    [value]="nomeDoAluno()"
                    (input)="digitarAluno($event)"
                  />
                  @if (store.encontrados().length > 0) {
                    <ul class="encontrados" aria-label="Alunos encontrados">
                      @for (aluno of store.encontrados(); track aluno.id) {
                        <li>
                          <button type="button" (click)="escolherAluno(aluno)">
                            {{ aluno.nome }}
                          </button>
                        </li>
                      }
                    </ul>
                  }
                </div>
                @if (pedeAvaliador()) {
                  <div class="rotulado">
                    <span class="rotulo">Avaliador</span>
                    <ui-select
                      ariaLabel="Avaliador"
                      placeholder="Escolha"
                      [options]="avaliadores()"
                      [(value)]="avaliadorId"
                    />
                  </div>
                }
                <div class="linha-de-campos">
                  <div class="rotulado" style="flex: 1 1 90px">
                    <label for="avaliacao-peso">Peso (kg)</label>
                    <input
                      id="avaliacao-peso"
                      class="campo"
                      inputmode="decimal"
                      autocomplete="off"
                      enterkeyhint="next"
                      maxlength="5"
                      [value]="texto().peso"
                      (input)="digitar('peso', $event)"
                    />
                  </div>
                  <div class="rotulado" style="flex: 1 1 90px">
                    <label for="avaliacao-altura">Altura (cm)</label>
                    <input
                      id="avaliacao-altura"
                      class="campo"
                      inputmode="numeric"
                      autocomplete="off"
                      enterkeyhint="next"
                      maxlength="3"
                      [value]="texto().altura"
                      (input)="digitar('altura', $event)"
                    />
                  </div>
                  <div class="rotulado" style="flex: 1 1 80px">
                    <label for="avaliacao-imc">IMC</label>
                    <input
                      id="avaliacao-imc"
                      class="campo"
                      readonly
                      tabindex="-1"
                      [value]="imc()"
                    />
                  </div>
                </div>
                @for (grupo of grupos; track $index) {
                  <div class="linha-de-campos">
                    @for (item of grupo; track item.campo) {
                      <div class="rotulado" [style.flex]="'1 1 ' + item.base + 'px'">
                        <label [for]="'avaliacao-' + item.campo">{{ item.rotulo }}</label>
                        <input
                          class="campo"
                          inputmode="decimal"
                          autocomplete="off"
                          enterkeyhint="next"
                          maxlength="5"
                          [id]="'avaliacao-' + item.campo"
                          [value]="texto()[item.campo]"
                          (input)="digitar(item.campo, $event)"
                        />
                      </div>
                    }
                  </div>
                }
                <div class="rotulado">
                  <label for="avaliacao-restricoes">Lesões ou restrições</label>
                  <input
                    id="avaliacao-restricoes"
                    class="campo"
                    autocomplete="off"
                    enterkeyhint="done"
                    maxlength="500"
                    [value]="texto().restricoes"
                    (input)="digitar('restricoes', $event)"
                  />
                </div>
                <div class="chave">
                  <span>Aluno autorizou o registro</span>
                  <ui-toggle
                    label="Aluno autorizou o registro"
                    [hideLabel]="true"
                    [(checked)]="autorizou"
                  />
                </div>
                <div class="chave">
                  <span>Mostrar resultado no app do aluno</span>
                  <ui-toggle
                    label="Mostrar resultado no app do aluno"
                    [hideLabel]="true"
                    [checked]="mostrarNoApp()"
                    (checkedChange)="mostrarEscolhido.set($event)"
                  />
                </div>
                @if (erro()) {
                  <p class="erro" role="alert">{{ erro() }}</p>
                }
                <div class="botoes">
                  <ui-button variant="accent" type="submit" [loading]="store.salvando()">
                    Salvar avaliação
                  </ui-button>
                  <ui-button variant="outline" (click)="limpar()">Cancelar</ui-button>
                </div>
              </form>
            </section>
          }
        </div>
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />

    <app-gaveta-da-avaliacao
      [aberta]="gavetaAberta()"
      [avaliacao]="vista()"
      [erro]="erroDaGaveta()"
      (fechar)="fecharGaveta()"
    />
  `,
})
export class AvaliacoesPage {
  protected readonly store = inject(AvaliacoesStore);
  private readonly toast = inject(ToastService);
  private readonly permissoes = inject(PERMISSION_CHECKER);
  private readonly campoDoAluno = viewChild<ElementRef<HTMLInputElement>>('campoDoAluno');

  protected readonly colunas = COLUNAS;
  protected readonly grupos = [COMPOSICAO, CIRCUNFERENCIAS];
  protected readonly linhasDeEspera = [1, 2, 3];
  protected readonly tutorial = TUTORIAL_AVALIACOES;
  protected readonly tutorialAberto = signal(false);
  private readonly podeVer = this.permissoes.pode('saude:avaliacoes:ver');
  protected readonly podeRegistrar = this.permissoes.pode('saude:criar');

  protected readonly nomeDoAluno = signal('');
  private readonly alunoId = signal<string | null>(null);
  protected readonly avaliadorId = signal('');
  protected readonly texto = signal<Texto>(FORMULARIO_VAZIO);
  /** Começa desligada: só liga sozinha se o aluno já autorizou. */
  protected readonly autorizou = signal(false);
  protected readonly mostrarEscolhido = signal<boolean | null>(null);
  protected readonly erro = signal<string | null>(null);

  protected readonly gavetaAberta = signal(false);
  protected readonly vista = signal<AvaliacaoAberta | null>(null);
  protected readonly erroDaGaveta = signal<string | null>(null);

  /** Sem a permissão, a tela nem consulta (o 403 iria para o log como tentativa negada). */
  protected readonly estado = computed(() =>
    this.podeVer ? this.store.estado() : ('sem-permissao' as const),
  );
  protected readonly indicadores = computed(() => {
    const resumo = this.store.resumo();
    return resumo
      ? {
          noMes: String(resumo.avaliacoesNoMes),
          meta: `Meta de ${resumo.metaMensal}`,
          aRefazer: String(resumo.aRefazer),
          prazo: `Mais de ${resumo.periodicidadeDias} dias`,
          comRestricao: String(resumo.comRestricao),
          semAvaliacao: String(resumo.semAvaliacao),
        }
      : null;
  });
  protected readonly frequencia = computed(() => {
    const dias = this.store.resumo()?.periodicidadeDias;
    return dias ? `Uma avaliação a cada ${dias} dias` : '';
  });
  protected readonly linhas = computed(() =>
    this.store.avaliacoes().map((avaliacao) => ({
      id: avaliacao.id,
      aluno: avaliacao.alunoNome,
      data: formatarDataBr(avaliacao.data, 'data'),
      peso: comUnidade(avaliacao.pesoDecimos, ' kg'),
      gordura: comUnidade(avaliacao.gorduraDecimos, '%'),
      situacao: textoDaSituacao(avaliacao.situacao, avaliacao.venceEmDias),
      tom: tomDaSituacao(avaliacao.situacao),
    })),
  );
  protected readonly pedeAvaliador = computed(() => {
    const opcoes = this.store.opcoes();
    return opcoes !== null && opcoes.avaliadorPadraoId === null;
  });
  protected readonly avaliadores = computed<SelectOption[]>(() =>
    this.store.profissionais().map(({ id, nome }) => ({ value: id, label: nome })),
  );
  protected readonly mostrarNoApp = computed(
    () => this.mostrarEscolhido() ?? this.store.opcoes()?.mostrarNoAppPorPadrao ?? true,
  );
  protected readonly imc = computed(() => {
    const decimos = this.store.imc();
    return decimos === null ? '' : comUmaCasa(decimos);
  });

  constructor() {
    if (this.podeVer) {
      this.store.carregar();
      if (this.podeRegistrar) {
        this.store.carregarFormulario();
      }
    }
  }

  protected nova(): void {
    this.limpar();
    this.campoDoAluno()?.nativeElement.focus();
  }

  protected limpar(): void {
    this.nomeDoAluno.set('');
    this.alunoId.set(null);
    this.avaliadorId.set('');
    this.texto.set(FORMULARIO_VAZIO);
    this.autorizou.set(false);
    this.mostrarEscolhido.set(null);
    this.erro.set(null);
    this.store.buscarAlunos('');
    this.store.calcularImc(null);
  }

  protected digitarAluno(evento: Event): void {
    const nome = (evento.target as HTMLInputElement).value;
    this.nomeDoAluno.set(nome);
    this.alunoId.set(null);
    this.autorizou.set(false);
    this.store.buscarAlunos(nome);
  }

  protected escolherAluno(aluno: AlunoEncontrado): void {
    this.nomeDoAluno.set(aluno.nome);
    this.alunoId.set(aluno.id);
    this.store.buscarAlunos('');
    this.store.autorizacaoDoAluno(aluno.id).subscribe((autorizado) => {
      if (this.alunoId() === aluno.id) {
        this.autorizou.set(autorizado);
      }
    });
  }

  protected digitar(campo: keyof Texto, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.texto.update((texto) => ({ ...texto, [campo]: valor }));
    if (campo === 'peso' || campo === 'altura') {
      this.store.calcularImc(this.pesoEAltura());
    }
  }

  protected salvar(evento: Event): void {
    evento.preventDefault();
    const alunoId = this.alunoId();
    if (!alunoId) {
      this.erro.set('Escolha o aluno na lista da busca.');
      return;
    }
    if (this.pedeAvaliador() && !this.avaliadorId()) {
      this.erro.set('Escolha o avaliador.');
      return;
    }
    const obrigatorios = this.store.opcoes()?.camposObrigatorios ?? ['peso', 'altura'];
    const medidas: Partial<Record<(typeof CHAVE_NA_API)[CampoDeMedida], number | null>> = {};
    for (const campo of CAMPOS) {
      const digitado = this.texto()[campo];
      const valor = campo === 'altura' ? lerInteiro(digitado) : lerDecimos(digitado);
      const nome = NOME_DO_CAMPO[campo];
      if (valor === undefined) {
        this.erro.set(`Confira o valor de ${nome}.`);
        return;
      }
      if (valor === null && obrigatorios.includes(campo)) {
        this.erro.set(`Informe: ${nome}.`);
        return;
      }
      medidas[CHAVE_NA_API[campo]] = valor;
    }
    if (!this.autorizou()) {
      this.erro.set('Sem a autorização do aluno, a avaliação não pode ser salva.');
      return;
    }
    this.erro.set(null);
    this.store
      .registrar({
        ...medidas,
        alunoId,
        ...(this.avaliadorId() ? { avaliadorId: this.avaliadorId() } : {}),
        restricoes: this.texto().restricoes.trim() || null,
        alunoAutorizou: true,
        mostrarNoApp: this.mostrarNoApp(),
      })
      .subscribe({
        next: () => {
          this.limpar();
          this.toast.show({ message: 'Avaliação salva.', tone: 'success' });
        },
        error: (falha: unknown) =>
          this.erro.set(mensagemDaApi(falha, 'Não foi possível salvar a avaliação.')),
      });
  }

  protected ver(id: string): void {
    this.vista.set(null);
    this.erroDaGaveta.set(null);
    this.gavetaAberta.set(true);
    this.store.abrir(id).subscribe({
      next: (avaliacao) => {
        if (this.gavetaAberta()) {
          this.vista.set(avaliacao);
        }
      },
      error: (falha: unknown) =>
        this.erroDaGaveta.set(mensagemDaApi(falha, 'Não foi possível abrir a avaliação.')),
    });
  }

  /** Ao fechar, o dado de saúde sai da memória da tela. */
  protected fecharGaveta(): void {
    this.gavetaAberta.set(false);
    this.vista.set(null);
    this.erroDaGaveta.set(null);
  }

  /** Peso e altura prontos para o IMC (dentro das faixas que a API aceita), ou nulo. */
  private pesoEAltura(): PesoEAltura | null {
    const pesoDecimos = lerDecimos(this.texto().peso);
    const alturaCm = lerInteiro(this.texto().altura);
    return pesoDecimos && alturaCm && pesoDecimos >= 200 && pesoDecimos <= 4000
      ? alturaCm >= 80 && alturaCm <= 250
        ? { pesoDecimos, alturaCm }
        : null
      : null;
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { KeyboardSafe, PERMISSION_CHECKER } from '@gymos/shared-forms';
import {
  Button,
  ErrorState,
  NoPermissionState,
  PageHeader,
  Select,
  type SelectOption,
  Skeleton,
  ToastService,
  Toggle,
  TutorialOverlay,
} from '@gymos/ui';
import { ESTILOS_DO_CABECALHO_DAS_REGRAS } from '../../../core/estilos-das-regras';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { AbasDeAulas } from '../components/abas-de-aulas';
import { RegrasStore } from '../data-access/aulas.store';
import type { RegrasDasAulas } from '../models/aulas';
import { ESTILOS_DA_CHAVE, ESTILOS_DAS_AULAS, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import { TUTORIAL_REGRAS } from '../utils/tutorial';

type CampoDeChave = {
  [C in keyof RegrasDasAulas]-?: RegrasDasAulas[C] extends boolean ? C : never;
}[keyof RegrasDasAulas];
type CampoNumerico = {
  [C in keyof RegrasDasAulas]-?: RegrasDasAulas[C] extends number ? C : never;
}[keyof RegrasDasAulas];

type Linha = { titulo: string; descricao: string } & (
  | { tipo: 'chave'; campo: CampoDeChave }
  | { tipo: 'numero'; campo: CampoNumerico; unidade: string; minimo: number; maximo: number }
  | { tipo: 'abertura' }
  | { tipo: 'presenca' }
);

interface Bloco {
  alvo: string;
  titulo: string;
  subtitulo: string;
  linhas: readonly Linha[];
}

const chave = (titulo: string, descricao: string, campo: CampoDeChave): Linha => ({
  tipo: 'chave',
  titulo,
  descricao,
  campo,
});

const numero = (
  titulo: string,
  descricao: string,
  campo: CampoNumerico,
  unidade: string,
  minimo: number,
  maximo: number,
): Linha => ({ tipo: 'numero', titulo, descricao, campo, unidade, minimo, maximo });

/** Duas colunas de `AulasConfig.html`. */
const COLUNAS: readonly (readonly Bloco[])[] = [
  [
    {
      alvo: 'reservas',
      titulo: 'Reservas',
      subtitulo: 'Quando e como o aluno pode reservar',
      linhas: [
        chave('Reserva pelo app', 'Se desligado, só a recepção reserva', 'reservaPeloApp'),
        numero(
          'Reservar com até',
          'Antecedência máxima para reservar',
          'antecedenciaMaximaDias',
          'dias',
          1,
          60,
        ),
        numero(
          'Cancelar sem penalidade até',
          'Antes do início da aula',
          'cancelarSemPenalidadeHoras',
          'horas',
          0,
          72,
        ),
        { tipo: 'abertura', titulo: 'Reserva abre', descricao: 'Para cada aula' },
      ],
    },
    {
      alvo: 'faltas',
      titulo: 'Faltas e penalidades',
      subtitulo: 'Evita vaga reservada e não usada',
      linhas: [
        numero(
          'Bloquear reservas após faltas',
          'Faltas sem cancelar',
          'bloquearAposFaltas',
          'faltas',
          0,
          20,
        ),
        numero('Tempo de bloqueio', 'Depois de atingir o limite', 'diasDeBloqueio', 'dias', 1, 90),
        chave('Aviso ao aluno', 'Mensagem no app a cada falta', 'avisarACadaFalta'),
      ],
    },
  ],
  [
    {
      alvo: 'fila',
      titulo: 'Lista de espera',
      subtitulo: 'Quando a aula lota',
      linhas: [
        chave('Lista de espera ativa', 'Aluno entra na fila automaticamente', 'listaDeEsperaAtiva'),
        chave('Promover o primeiro da fila', 'Quando alguém cancela', 'promoverPrimeiroDaFila'),
        numero(
          'Tempo para confirmar a vaga',
          'Depois disso, chama o próximo',
          'minutosParaConfirmar',
          'min',
          1,
          240,
        ),
      ],
    },
    {
      alvo: 'avisos',
      titulo: 'Notificações',
      subtitulo: 'Avisos enviados pelo app',
      linhas: [
        numero(
          'Lembrete antes da aula',
          'Padrão para novas aulas',
          'lembreteMinutos',
          'min',
          1,
          1440,
        ),
        chave('Aula cancelada ou alterada', 'Avisa quem reservou', 'avisarAulaAlterada'),
        chave('Vaga liberada', 'Avisa quem está na fila', 'avisarVagaLiberada'),
        chave('Resumo diário ao professor', 'Alunos reservados do dia', 'resumoDiarioAoProfessor'),
      ],
    },
    {
      alvo: 'presenca',
      titulo: 'Presença',
      subtitulo: 'Como a presença é registrada',
      linhas: [
        { tipo: 'presenca', titulo: 'Check-in na aula', descricao: 'Quem marca a presença' },
        numero(
          'Fechar presença',
          'Depois do início da aula',
          'fecharPresencaMinutos',
          'min',
          0,
          240,
        ),
      ],
    },
  ],
];

const PRESENCA: readonly SelectOption[] = [
  { value: 'professor_e_catraca', label: 'Professor e catraca' },
  { value: 'professor', label: 'Só o professor' },
  { value: 'catraca', label: 'Só a catraca' },
];

const DIAS_DE_ABERTURA = [1, 2, 3, 5, 7, 14, 30];

/** O mesmo texto padrão da API (`MENSAGEM_DE_FALTA_PADRAO`). */
const MENSAGEM_DE_FALTA_PADRAO =
  'Sentimos sua falta na aula {aula} de {data}. Que tal reservar a próxima?';
const MENSAGEM_DE_FALTA_MAXIMO = 300;

/** Regras das aulas (`/aulas/configuracoes`, `AulasConfig.html`). */
@Component({
  selector: 'app-regras-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [RegrasStore],
  imports: [
    KeyboardSafe,
    PageHeader,
    Button,
    Select,
    Toggle,
    Skeleton,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDeAulas,
  ],
  styles: [
    ESTILOS_DAS_AULAS,
    ESTILOS_DOS_CONTROLES,
    ESTILOS_DA_CHAVE,
    ESTILOS_DO_CABECALHO_DAS_REGRAS,
    `
      :host {
        /* Com o teclado aberto, o último campo ainda consegue rolar até o centro. */
        padding-bottom: var(--teclado-altura, 0px);
      }
      .colunas {
        display: flex;
        flex-wrap: wrap;
        gap: 20px;
        align-items: flex-start;
      }
      .coluna {
        display: flex;
        flex: 1 1 420px;
        flex-direction: column;
        gap: 20px;
        min-width: 0;
      }
      .linha {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        padding: 13px 0;
        border-top: 1px solid var(--divider);
      }
      .linha__texto {
        min-width: 0;
      }
      .linha__titulo {
        font-size: 14px;
        font-weight: var(--font-weight-semibold);
      }
      .linha__descricao {
        margin-top: 2px;
        color: var(--muted);
        font-size: 12px;
        line-height: 1.4;
      }
      .numero {
        display: flex;
        flex: none;
        align-items: center;
        gap: 6px;
        color: var(--muted);
        font-size: 13px;
      }
      /* 70 × 38 px mais a borda, como no protótipo. */
      .numero input {
        width: 72px;
        height: 40px;
        padding: 0 6px;
        font-weight: var(--font-weight-semibold);
        text-align: center;
      }
      .mensagem {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 0 0 13px;
      }
      .mensagem label {
        font-size: 13px;
        font-weight: var(--font-weight-semibold);
      }
      .mensagem textarea {
        height: auto;
        min-height: 72px;
        padding: 10px 12px;
        line-height: 1.4;
        resize: vertical;
      }
      .mensagem__dica {
        margin: 0;
        color: var(--muted);
        font-size: 12px;
      }
      :host ::ng-deep .linha ui-select {
        flex: none;
        width: 150px;
      }
      :host ::ng-deep .linha ui-select.largo {
        width: 190px;
      }
      :host ::ng-deep .linha ui-select select {
        height: 38px;
      }
    `,
  ],
  template: `
    <ui-page-header
      data-tutorial="cabecalho"
      heading="Aulas"
      subtitle="Regras de reserva, presença e avisos das aulas."
      (helpClick)="tutorialAberto.set(true)"
    >
      @if (podeSalvar()) {
        <ui-button actions variant="outline" size="lg" (click)="descartar()">Descartar</ui-button>
      }
      @if (podeSalvar()) {
        <ui-button
          actions
          variant="accent"
          size="lg"
          [loading]="store.salvando()"
          (click)="salvar()"
        >
          Salvar alterações
        </ui-button>
      }
    </ui-page-header>

    <app-abas-de-aulas data-tutorial="abas" />

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          <ui-skeleton height="480px" />
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar as regras"
          description="Confira a conexão e tente de novo."
          (retry)="carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        @if (erro()) {
          <p class="erro" role="alert">{{ erro() }}</p>
        }
        <div class="colunas" appKeyboardSafe>
          @for (coluna of colunas; track $index) {
            <div class="coluna">
              @for (bloco of coluna; track bloco.alvo) {
                <section class="cartao" [attr.data-tutorial]="bloco.alvo">
                  <h2 class="titulo">{{ bloco.titulo }}</h2>
                  <p class="subtitulo">{{ bloco.subtitulo }}</p>
                  @for (linha of bloco.linhas; track linha.titulo) {
                    <div class="linha">
                      <div class="linha__texto">
                        <div class="linha__titulo">{{ linha.titulo }}</div>
                        <div class="linha__descricao">{{ linha.descricao }}</div>
                      </div>
                      @switch (linha.tipo) {
                        @case ('chave') {
                          <ui-toggle
                            [label]="linha.titulo"
                            [hideLabel]="true"
                            [disabled]="!podeEditar"
                            [checked]="rascunho()?.[linha.campo] ?? false"
                            (checkedChange)="definir(linha.campo, $event)"
                          />
                        }
                        @case ('numero') {
                          <span class="numero">
                            <input
                              class="campo"
                              inputmode="numeric"
                              autocomplete="off"
                              enterkeyhint="next"
                              maxlength="4"
                              [attr.aria-label]="linha.titulo + ' (' + linha.unidade + ')'"
                              [disabled]="!podeEditar"
                              [value]="textos()[linha.campo] ?? ''"
                              (input)="digitar(linha.campo, $event)"
                            />
                            <span>{{ linha.unidade }}</span>
                          </span>
                        }
                        @case ('abertura') {
                          <ui-select
                            [ariaLabel]="linha.titulo"
                            [disabled]="!podeEditar"
                            [options]="opcoesDeAbertura()"
                            [value]="'' + (rascunho()?.aberturaDias ?? 7)"
                            (valueChange)="definir('aberturaDias', numeroDe($event))"
                          />
                        }
                        @case ('presenca') {
                          <ui-select
                            class="largo"
                            [ariaLabel]="linha.titulo"
                            [disabled]="!podeEditar"
                            [options]="opcoesDePresenca"
                            [value]="rascunho()?.quemMarcaPresenca ?? 'professor_e_catraca'"
                            (valueChange)="definirPresenca($event)"
                          />
                        }
                      }
                    </div>
                    @if (
                      linha.tipo === 'chave' &&
                      linha.campo === 'avisarACadaFalta' &&
                      rascunho()?.avisarACadaFalta
                    ) {
                      <div class="mensagem">
                        <label for="mensagem-de-falta">Mensagem enviada ao aluno</label>
                        <textarea
                          id="mensagem-de-falta"
                          class="campo"
                          rows="3"
                          enterkeyhint="done"
                          aria-describedby="dica-da-mensagem-de-falta"
                          [attr.maxlength]="maximoDaMensagem"
                          [disabled]="!podeEditar"
                          [value]="mensagemDeFalta()"
                          (input)="definir('mensagemDeFalta', valorDe($event))"
                        ></textarea>
                        <p class="mensagem__dica" id="dica-da-mensagem-de-falta">
                          {{ '{aula}' }} e {{ '{data}' }} viram o nome e o dia da aula.
                        </p>
                      </div>
                    }
                  }
                </section>
              }
            </div>
          }
        </div>
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class RegrasPage {
  protected readonly store = inject(RegrasStore);
  private readonly toast = inject(ToastService);

  protected readonly colunas = COLUNAS;
  protected readonly opcoesDePresenca = PRESENCA;
  protected readonly numeroDe = Number;
  protected readonly maximoDaMensagem = MENSAGEM_DE_FALTA_MAXIMO;
  protected readonly tutorial = TUTORIAL_REGRAS;
  protected readonly tutorialAberto = signal(false);
  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode('aulas:editar');
  protected readonly erro = signal<string | null>(null);
  protected readonly podeSalvar = computed(
    () => this.podeEditar && this.store.estado() === 'pronto',
  );

  /** O que foi mexido sobre o que a API devolveu; "Descartar" volta a ele. */
  private readonly mudancas = signal<Partial<RegrasDasAulas>>({});
  private readonly digitados = signal<Partial<Record<CampoNumerico, string>>>({});

  protected readonly rascunho = computed<RegrasDasAulas | null>(() => {
    const regras = this.store.regras();
    return regras ? { ...regras, ...this.mudancas() } : null;
  });
  protected readonly textos = computed<Partial<Record<CampoNumerico, string>>>(() => {
    const regras = this.store.regras();
    if (!regras) {
      return {};
    }
    const salvos = Object.fromEntries(
      Object.entries(regras).flatMap(([campo, valor]) =>
        typeof valor === 'number' ? [[campo, String(valor)]] : [],
      ),
    );
    return { ...salvos, ...this.digitados() };
  });
  /** Vazia, a API grava o texto padrão; aqui ela continua vazia até salvar. */
  protected readonly mensagemDeFalta = computed(
    () => this.rascunho()?.mensagemDeFalta ?? MENSAGEM_DE_FALTA_PADRAO,
  );
  protected readonly opcoesDeAbertura = computed<SelectOption[]>(() => {
    const atual = this.rascunho()?.aberturaDias ?? 7;
    return [...new Set([...DIAS_DE_ABERTURA, atual])]
      .sort((a, b) => a - b)
      .map((dias) => ({
        value: String(dias),
        label: `${dias} ${dias === 1 ? 'dia' : 'dias'} antes`,
      }));
  });

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.descartar();
    this.store.carregar();
  }

  protected descartar(): void {
    this.mudancas.set({});
    this.digitados.set({});
    this.erro.set(null);
  }

  protected definir<C extends keyof RegrasDasAulas>(campo: C, valor: RegrasDasAulas[C]): void {
    this.mudancas.update((mudancas) => ({ ...mudancas, [campo]: valor }));
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLTextAreaElement).value;
  }

  protected definirPresenca(valor: string): void {
    this.definir('quemMarcaPresenca', valor as RegrasDasAulas['quemMarcaPresenca']);
  }

  protected digitar(campo: CampoNumerico, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value.replace(/\D/g, '');
    (evento.target as HTMLInputElement).value = valor;
    this.digitados.update((digitados) => ({ ...digitados, [campo]: valor }));
  }

  protected salvar(): void {
    const regras = this.rascunho();
    if (!regras) {
      return;
    }
    const numeros: Partial<Record<CampoNumerico, number>> = {};
    for (const linha of COLUNAS.flat().flatMap((bloco) => bloco.linhas)) {
      if (linha.tipo !== 'numero') {
        continue;
      }
      const texto = this.textos()[linha.campo] ?? '';
      const valor = Number(texto);
      if (texto === '' || valor < linha.minimo || valor > linha.maximo) {
        this.erro.set(`${linha.titulo}: use um número de ${linha.minimo} a ${linha.maximo}.`);
        return;
      }
      numeros[linha.campo] = valor;
    }
    this.erro.set(null);
    this.store.salvar({ ...regras, ...numeros }).subscribe({
      next: () => {
        this.descartar();
        this.toast.show({ message: 'Regras das aulas salvas.', tone: 'success' });
      },
      error: (falha: unknown) =>
        this.erro.set(mensagemDaApi(falha, 'Não foi possível salvar as regras.')),
    });
  }
}

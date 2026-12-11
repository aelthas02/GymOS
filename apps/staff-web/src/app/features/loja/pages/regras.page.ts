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
import { AbasDaLoja } from '../components/abas-da-loja';
import { RegrasDaLojaStore } from '../data-access/loja.store';
import type { RegrasDaLoja } from '../models/loja';
import { lerPercentual, percentualEmTexto } from '../utils/apresentacao';
import { ESTILOS_DA_CHAVE, ESTILOS_DA_LOJA, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import { TUTORIAL_REGRAS } from '../utils/tutorial';

type CampoDeChave = {
  [C in keyof RegrasDaLoja]: RegrasDaLoja[C] extends boolean ? C : never;
}[keyof RegrasDaLoja];
type CampoNumerico = {
  [C in keyof RegrasDaLoja]: RegrasDaLoja[C] extends number ? C : never;
}[keyof RegrasDaLoja];

type Linha = { titulo: string; descricao: string } & (
  | { tipo: 'chave'; campo: CampoDeChave }
  | { tipo: 'numero'; campo: CampoNumerico; unidade: string; minimo: number; maximo: number }
  | { tipo: 'percentual'; campo: CampoNumerico }
  | { tipo: 'ordenacao' }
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

/** Duas colunas de `LojaConfig.html`. */
const COLUNAS: readonly (readonly Bloco[])[] = [
  [
    {
      alvo: 'pagamentos',
      titulo: 'Pagamentos',
      subtitulo: 'Formas aceitas no app do aluno',
      linhas: [
        chave('PIX', 'Confirmação automática', 'pix'),
        chave('Cartão de crédito', 'Pago pelo app', 'cartao'),
        numero('Parcelar em até', 'Sem juros para o aluno', 'cartaoParcelasMax', 'vezes', 1, 12),
        chave('Pagar no balcão', 'Aluno paga ao retirar', 'pagarNoBalcao'),
      ],
    },
    {
      alvo: 'descontos',
      titulo: 'Descontos',
      subtitulo: 'Benefícios para alunos',
      linhas: [
        {
          tipo: 'percentual',
          titulo: 'Desconto para plano anual',
          descricao: 'Em todos os produtos',
          campo: 'descontoPlanoAnualPontosBase',
        },
        chave('Cupom de primeira compra', 'Aparece no app', 'cupomPrimeiraCompra'),
      ],
    },
  ],
  [
    {
      alvo: 'estoque',
      titulo: 'Estoque',
      subtitulo: 'Controle e avisos',
      linhas: [
        numero(
          'Estoque mínimo padrão',
          'Para novos produtos',
          'estoqueMinimoPadrao',
          'unid.',
          0,
          9999,
        ),
        chave('Avisar estoque baixo', 'Notifica gerência e recepção', 'avisarEstoqueBaixo'),
        chave('Bloquear venda sem estoque', 'Produto some do app', 'bloquearVendaSemEstoque'),
      ],
    },
    {
      alvo: 'entrega',
      titulo: 'Entrega e retirada',
      subtitulo: 'Como o aluno recebe',
      linhas: [
        chave('Retirar no balcão', 'Aviso quando o pedido estiver pronto', 'retiradaNoBalcao'),
        chave('Entrega na academia', 'Para alunos que não estão no local', 'entregaNaAcademia'),
        numero(
          'Prazo para retirada',
          'Depois disso o pedido é cancelado',
          'prazoDeRetiradaDias',
          'dias',
          1,
          60,
        ),
      ],
    },
    {
      alvo: 'vitrine',
      titulo: 'Vitrine e nota fiscal',
      subtitulo: 'Exibição e fiscal',
      linhas: [
        { tipo: 'ordenacao', titulo: 'Ordenar vitrine por', descricao: '' },
        chave('Mostrar produtos sem estoque', 'Marcados como indisponíveis', 'mostrarSemEstoque'),
        chave('Emitir nota fiscal', 'NFC-e em cada venda', 'emitirNfce'),
      ],
    },
  ],
];

const ORDENACOES: readonly SelectOption[] = [
  { value: 'mais_vendidos', label: 'Mais vendidos' },
  { value: 'nome', label: 'Nome' },
  { value: 'menor_preco', label: 'Menor preço' },
];

/** Regras da loja (`/loja/configuracoes`, `LojaConfig.html`). */
@Component({
  selector: 'app-regras-da-loja-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [RegrasDaLojaStore],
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
    AbasDaLoja,
  ],
  styles: [
    ESTILOS_DA_LOJA,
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
      :host ::ng-deep .linha ui-select {
        flex: none;
        width: 150px;
      }
      :host ::ng-deep .linha ui-select select {
        height: 38px;
      }
    `,
  ],
  template: `
    <ui-page-header
      heading="Loja"
      subtitle="Pagamentos, estoque, entrega e vitrine da loja."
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

    <app-abas-da-loja />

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
                        @case ('percentual') {
                          <span class="numero">
                            <input
                              class="campo"
                              inputmode="decimal"
                              autocomplete="off"
                              enterkeyhint="next"
                              maxlength="5"
                              [attr.aria-label]="linha.titulo + ' (%)'"
                              [disabled]="!podeEditar"
                              [value]="textos()[linha.campo] ?? ''"
                              (input)="digitar(linha.campo, $event)"
                            />
                            <span>%</span>
                          </span>
                        }
                        @case ('ordenacao') {
                          <ui-select
                            [ariaLabel]="linha.titulo"
                            [disabled]="!podeEditar"
                            [options]="ordenacoes"
                            [value]="rascunho()?.ordenacaoDaVitrine ?? 'mais_vendidos'"
                            (valueChange)="definirOrdenacao($event)"
                          />
                        }
                      }
                    </div>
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
export class RegrasDaLojaPage {
  protected readonly store = inject(RegrasDaLojaStore);
  private readonly toast = inject(ToastService);

  protected readonly colunas = COLUNAS;
  protected readonly ordenacoes = ORDENACOES;
  protected readonly tutorial = TUTORIAL_REGRAS;
  protected readonly tutorialAberto = signal(false);
  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode('loja:editar');
  protected readonly erro = signal<string | null>(null);
  protected readonly podeSalvar = computed(
    () => this.podeEditar && this.store.estado() === 'pronto',
  );

  /** O que foi mexido sobre o que a API devolveu; "Descartar" volta a ele. */
  private readonly mudancas = signal<Partial<RegrasDaLoja>>({});
  private readonly digitados = signal<Partial<Record<CampoNumerico, string>>>({});

  protected readonly rascunho = computed<RegrasDaLoja | null>(() => {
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
    return {
      ...salvos,
      descontoPlanoAnualPontosBase: percentualEmTexto(regras.descontoPlanoAnualPontosBase),
      ...this.digitados(),
    };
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

  protected definir<C extends keyof RegrasDaLoja>(campo: C, valor: RegrasDaLoja[C]): void {
    this.mudancas.update((mudancas) => ({ ...mudancas, [campo]: valor }));
  }

  protected definirOrdenacao(valor: string): void {
    this.definir('ordenacaoDaVitrine', valor as RegrasDaLoja['ordenacaoDaVitrine']);
  }

  protected digitar(campo: CampoNumerico, evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const proibidos = campo === 'descontoPlanoAnualPontosBase' ? /[^\d,]/g : /\D/g;
    const valor = entrada.value.replace('.', ',').replace(proibidos, '');
    entrada.value = valor;
    this.digitados.update((digitados) => ({ ...digitados, [campo]: valor }));
  }

  protected salvar(): void {
    const regras = this.rascunho();
    if (!regras) {
      return;
    }
    const numeros: Partial<Record<CampoNumerico, number>> = {};
    for (const linha of COLUNAS.flat().flatMap((bloco) => bloco.linhas)) {
      if (linha.tipo === 'percentual') {
        const pontosBase = lerPercentual(this.textos()[linha.campo] ?? '');
        if (pontosBase === null || pontosBase > 9000) {
          this.erro.set(`${linha.titulo}: use um percentual de 0 a 90.`);
          return;
        }
        numeros[linha.campo] = pontosBase;
      }
      if (linha.tipo === 'numero') {
        const texto = this.textos()[linha.campo] ?? '';
        const valor = Number(texto);
        if (texto === '' || valor < linha.minimo || valor > linha.maximo) {
          this.erro.set(`${linha.titulo}: use um número de ${linha.minimo} a ${linha.maximo}.`);
          return;
        }
        numeros[linha.campo] = valor;
      }
    }
    this.erro.set(null);
    this.store.salvar({ ...regras, ...numeros }).subscribe({
      next: () => {
        this.descartar();
        this.toast.show({ message: 'Regras da loja salvas.', tone: 'success' });
      },
      error: (falha: unknown) =>
        this.erro.set(mensagemDaApi(falha, 'Não foi possível salvar as regras.')),
    });
  }
}

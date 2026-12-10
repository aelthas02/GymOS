import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { KeyboardSafe, PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Modal,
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
import { AbasDaLoja } from '../components/abas-da-loja';
import { CategoriasStore } from '../data-access/loja.store';
import type { Categoria, CorDeCategoria } from '../models/loja';
import { CORES, corDaCategoria } from '../utils/apresentacao';
import {
  ESTILOS_DA_CHAVE,
  ESTILOS_DA_LOJA,
  ESTILOS_DO_FORMULARIO,
  ESTILOS_DOS_CONTROLES,
} from '../utils/estilos';
import { TUTORIAL_CATEGORIAS } from '../utils/tutorial';

const COLUNAS: readonly TableColumn[] = [
  { key: 'nome', label: 'Categoria', width: 'minmax(0, 1.6fr)' },
  { key: 'produtos', label: 'Produtos', width: '100px', align: 'end' },
  { key: 'situacao', label: 'Situação', width: 'minmax(0, 1fr)' },
  { key: 'acoes', label: '', width: '190px' },
];

/** Categorias da vitrine (`/loja/categorias`, `LojaCategorias.html`). */
@Component({
  selector: 'app-categorias-da-loja-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CategoriasStore],
  imports: [
    KeyboardSafe,
    Permission,
    PageHeader,
    Button,
    Badge,
    Select,
    Toggle,
    Table,
    TableCell,
    Modal,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDaLoja,
  ],
  styles: [
    ESTILOS_DA_LOJA,
    ESTILOS_DOS_CONTROLES,
    ESTILOS_DO_FORMULARIO,
    ESTILOS_DA_CHAVE,
    `
      .lista {
        flex: 1.5 1 520px;
      }
      .formulario {
        flex: 1 1 320px;
      }
      .acoes {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .cores {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .cores__titulo {
        display: block;
        margin-bottom: 8px;
      }
      /* No protótipo o bloco tem 100 px de altura (flex-basis numa coluna). */
      .posicao {
        min-height: 100px;
      }
      .cor {
        width: 34px;
        height: 34px;
        padding: 0;
        border: 0;
        border-radius: 10px;
        cursor: pointer;
      }
      .cor[aria-checked='true'] {
        outline: 3px solid var(--ink);
        outline-offset: 2px;
      }
      .cor:focus-visible {
        outline: 3px solid var(--accent-text);
        outline-offset: 2px;
      }
      :host ::ng-deep .formulario ui-select {
        width: 100%;
      }
      .dica {
        margin: 0;
        color: var(--muted);
        font-size: 12px;
        line-height: 1.5;
      }
    `,
  ],
  template: `
    <ui-page-header
      heading="Loja"
      subtitle="Agrupe os produtos para o aluno encontrar mais rápido."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button *appPermission="'loja:editar'" actions size="lg" (click)="limpar()">
        Nova categoria
      </ui-button>
    </ui-page-header>

    <app-abas-da-loja data-tutorial="abas" />

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          <ui-skeleton height="360px" />
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar as categorias"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <div class="colunas">
          <section class="lista" data-tutorial="lista" aria-labelledby="titulo-da-lista">
            <div class="lista__topo">
              <div>
                <h2 class="titulo" id="titulo-da-lista">Categorias</h2>
                <p class="subtitulo">Organizam a vitrine do app do aluno</p>
              </div>
            </div>
            @if (linhas().length === 0) {
              <ui-empty-state
                heading="Nenhuma categoria"
                description="Crie a primeira categoria da vitrine."
                [icon]="true"
              >
                <ui-button *appPermission="'loja:editar'" actions (click)="limpar()">
                  Nova categoria
                </ui-button>
              </ui-empty-state>
            } @else {
              <ui-table label="Categorias" minWidth="600px" [columns]="colunas" [rows]="linhas()">
                <ng-template uiTableCell="nome" let-linha>
                  <span class="item">
                    <span class="item__quadro" [style.background-color]="linha.quadro"></span>
                    <b>{{ linha.nome }}</b>
                  </span>
                </ng-template>
                <ng-template uiTableCell="produtos" let-linha>
                  <b>{{ linha.produtos }}</b>
                </ng-template>
                <ng-template uiTableCell="situacao" let-linha>
                  <ui-badge [variant]="linha.ativa ? 'ok' : 'off'">
                    {{ linha.ativa ? 'Ativa' : 'Inativa' }}
                  </ui-badge>
                </ng-template>
                <ng-template uiTableCell="acoes" let-linha>
                  <span class="acoes">
                    <ui-button
                      *appPermission="'loja:editar'"
                      variant="outline"
                      size="sm"
                      (click)="editar(linha.categoria)"
                    >
                      Editar
                    </ui-button>
                    <ui-button
                      *appPermission="'loja:excluir'"
                      variant="danger"
                      size="sm"
                      (click)="pedirExclusao(linha.categoria)"
                    >
                      Excluir
                    </ui-button>
                  </span>
                </ng-template>
              </ui-table>
            }
          </section>

          @if (podeEditar) {
            <section
              class="cartao formulario"
              data-tutorial="formulario"
              aria-labelledby="titulo-do-formulario"
              appKeyboardSafe
            >
              <h2 class="titulo" id="titulo-do-formulario">
                {{ editando() ? 'Editar categoria' : 'Nova categoria' }}
              </h2>
              <div class="campos">
                <div class="rotulado">
                  <label for="categoria-nome">Nome da categoria</label>
                  <input
                    id="categoria-nome"
                    class="campo"
                    autocomplete="off"
                    enterkeyhint="done"
                    maxlength="60"
                    [value]="nome()"
                    (input)="digitarNome($event)"
                  />
                </div>
                <div>
                  <span class="rotulo cores__titulo">Cor na vitrine</span>
                  <div class="cores" role="radiogroup" aria-label="Cor na vitrine">
                    @for (opcao of cores; track opcao.cor) {
                      <button
                        type="button"
                        role="radio"
                        class="cor"
                        [attr.aria-label]="opcao.nome"
                        [attr.aria-checked]="cor() === opcao.cor"
                        [style.background-color]="opcao.fundo"
                        (click)="cor.set(opcao.cor)"
                      ></button>
                    }
                  </div>
                </div>
                <div class="rotulado posicao">
                  <span class="rotulo">Posição na vitrine</span>
                  <ui-select
                    ariaLabel="Posição na vitrine"
                    [options]="posicoes()"
                    [value]="'' + posicaoEscolhida()"
                    (valueChange)="definirPosicao($event)"
                  />
                </div>
                <div class="chave">
                  <span>Categoria ativa</span>
                  <ui-toggle label="Categoria ativa" [hideLabel]="true" [(checked)]="ativa" />
                </div>
                <p class="dica">
                  Ao excluir uma categoria com produtos, escolha para onde eles vão.
                </p>
                @if (erro()) {
                  <p class="erro" role="alert">{{ erro() }}</p>
                }
                <div class="botoes">
                  <ui-button variant="accent" [loading]="store.salvando()" (click)="salvar()">
                    Salvar categoria
                  </ui-button>
                  <ui-button variant="outline" (click)="limpar()">Cancelar</ui-button>
                </div>
              </div>
            </section>
          }
        </div>
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />

    <ui-modal
      [open]="paraExcluir() !== null"
      heading="Excluir categoria"
      (openChange)="fechar($event)"
    >
      @if (paraExcluir(); as categoria) {
        @if (categoria.produtos > 0) {
          <p>
            {{ categoria.nome }} tem {{ categoria.produtos }}
            {{ categoria.produtos === 1 ? 'produto' : 'produtos' }}. Para onde
            {{ categoria.produtos === 1 ? 'ele vai' : 'eles vão' }}?
          </p>
          <ui-select
            ariaLabel="Categoria de destino"
            placeholder="Escolha a categoria"
            [options]="destinos()"
            [(value)]="destino"
          />
        } @else {
          <p>{{ categoria.nome }} sai da vitrine.</p>
        }
      }
      @if (erroAoExcluir()) {
        <p class="erro" role="alert">{{ erroAoExcluir() }}</p>
      }
      <ui-button
        footer
        variant="danger"
        [disabled]="faltaDestino()"
        [loading]="store.excluindo()"
        (click)="excluir()"
      >
        Excluir categoria
      </ui-button>
      <ui-button footer variant="outline" (click)="paraExcluir.set(null)">Cancelar</ui-button>
    </ui-modal>
  `,
})
export class CategoriasPage {
  protected readonly store = inject(CategoriasStore);
  private readonly toast = inject(ToastService);

  protected readonly colunas = COLUNAS;
  protected readonly cores = CORES.map((opcao) => ({ ...opcao, fundo: corDaCategoria(opcao.cor) }));
  protected readonly tutorial = TUTORIAL_CATEGORIAS;
  protected readonly tutorialAberto = signal(false);
  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode('loja:editar');

  protected readonly editando = signal<Categoria | null>(null);
  protected readonly nome = signal('');
  protected readonly cor = signal<CorDeCategoria>('verde');
  /** Nulo enquanto ninguém escolhe: a nova entra no fim. */
  protected readonly posicao = signal<number | null>(null);
  protected readonly ativa = signal(true);
  protected readonly erro = signal<string | null>(null);
  protected readonly paraExcluir = signal<Categoria | null>(null);
  protected readonly destino = signal('');
  protected readonly erroAoExcluir = signal<string | null>(null);

  private readonly ultimaPosicao = computed(
    () => this.store.categorias().length + (this.editando() ? 0 : 1),
  );
  protected readonly posicaoEscolhida = computed(() => this.posicao() ?? this.ultimaPosicao());
  protected readonly posicoes = computed<SelectOption[]>(() =>
    Array.from({ length: this.ultimaPosicao() }, (_, indice) => ({
      value: String(indice + 1),
      label: `${indice + 1}ª`,
    })),
  );
  protected readonly destinos = computed<SelectOption[]>(() =>
    this.store
      .categorias()
      .filter((categoria) => categoria.id !== this.paraExcluir()?.id)
      .map(({ id, nome }) => ({ value: id, label: nome })),
  );
  protected readonly faltaDestino = computed(
    () => (this.paraExcluir()?.produtos ?? 0) > 0 && this.destino() === '',
  );
  protected readonly linhas = computed(() =>
    this.store.categorias().map((categoria) => ({
      id: categoria.id,
      categoria,
      nome: categoria.nome,
      quadro: corDaCategoria(categoria.cor),
      produtos: categoria.produtos,
      ativa: categoria.ativa,
    })),
  );

  constructor() {
    this.store.carregar();
  }

  protected digitarNome(evento: Event): void {
    this.nome.set((evento.target as HTMLInputElement).value);
  }

  protected definirPosicao(valor: string): void {
    this.posicao.set(Number(valor));
  }

  protected limpar(): void {
    this.editando.set(null);
    this.nome.set('');
    this.cor.set('verde');
    this.posicao.set(null);
    this.ativa.set(true);
    this.erro.set(null);
  }

  protected editar(categoria: Categoria): void {
    this.erro.set(null);
    this.editando.set(categoria);
    this.nome.set(categoria.nome);
    this.cor.set(categoria.cor);
    this.posicao.set(categoria.posicao);
    this.ativa.set(categoria.ativa);
  }

  protected salvar(): void {
    const nome = this.nome().trim();
    if (!nome) {
      this.erro.set('Informe o nome da categoria.');
      return;
    }
    this.erro.set(null);
    this.store
      .salvar(
        { nome, cor: this.cor(), posicao: this.posicaoEscolhida(), ativa: this.ativa() },
        this.editando()?.id ?? null,
      )
      .subscribe({
        next: () => {
          this.limpar();
          this.toast.show({ message: 'Categoria salva.', tone: 'success' });
        },
        error: (falha: unknown) =>
          this.erro.set(mensagemDaApi(falha, 'Não foi possível salvar a categoria.')),
      });
  }

  protected pedirExclusao(categoria: Categoria): void {
    this.erroAoExcluir.set(null);
    this.destino.set('');
    this.paraExcluir.set(categoria);
  }

  protected fechar(aberto: boolean): void {
    if (!aberto) {
      this.paraExcluir.set(null);
    }
  }

  protected excluir(): void {
    const categoria = this.paraExcluir();
    if (!categoria || this.faltaDestino()) {
      return;
    }
    this.store.excluir(categoria.id, this.destino() || null).subscribe({
      next: () => {
        this.paraExcluir.set(null);
        if (this.editando()?.id === categoria.id) {
          this.limpar();
        }
        this.toast.show({ message: 'Categoria excluída.', tone: 'success' });
      },
      error: (falha: unknown) =>
        this.erroAoExcluir.set(mensagemDaApi(falha, 'Não foi possível excluir a categoria.')),
    });
  }
}

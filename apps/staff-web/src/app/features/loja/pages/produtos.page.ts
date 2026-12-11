import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { KeyboardSafe, MascaraBrl, PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import type { Centavos } from '@gymos/shared-money';
import {
  accentContrast,
  Badge,
  Button,
  cssVar,
  EmptyState,
  ErrorState,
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
import { ProdutosStore } from '../data-access/loja.store';
import type { Produto } from '../models/loja';
import { COR_DO_INATIVO, corDaCategoria, reais, SITUACAO_DO_PRODUTO } from '../utils/apresentacao';
import {
  ESTILOS_DA_CHAVE,
  ESTILOS_DA_LOJA,
  ESTILOS_DO_FORMULARIO,
  ESTILOS_DOS_CONTROLES,
} from '../utils/estilos';
import { TUTORIAL_PRODUTOS } from '../utils/tutorial';

const COLUNAS: readonly TableColumn[] = [
  { key: 'nome', label: 'Produto', width: 'minmax(0, 1.8fr)' },
  { key: 'preco', label: 'Preço', width: '90px', align: 'end' },
  { key: 'estoque', label: 'Estoque', width: '70px', align: 'end' },
  { key: 'situacao', label: 'Situação', width: '120px' },
  { key: 'acoes', label: '', width: '80px' },
];

/** Produtos da loja (`/loja/produtos`, `LojaProdutos.html`). */
@Component({
  selector: 'app-produtos-da-loja-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ProdutosStore],
  imports: [
    ReactiveFormsModule,
    KeyboardSafe,
    MascaraBrl,
    Permission,
    PageHeader,
    Button,
    Badge,
    Select,
    Toggle,
    Table,
    TableCell,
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
      .busca {
        box-sizing: border-box;
        width: 250px;
        height: 46px;
        padding: 0 14px;
        border: 1px solid var(--border);
        border-radius: 12px;
        background: var(--surface);
        color: var(--ink);
        font: var(--font-weight-regular) 14px var(--font);
      }
      .busca::placeholder {
        color: var(--muted);
      }
      .busca:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
      .lista {
        flex: 1 1 520px;
      }
      .formulario {
        flex: 0 1 330px;
      }
      .filtros {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .filtro {
        padding: 8px 14px;
        border: 1px solid var(--border);
        border-radius: 20px;
        background: var(--surface);
        color: var(--ink);
        font: var(--font-weight-semibold) 13px var(--font);
        white-space: nowrap;
        cursor: pointer;
      }
      .filtro[aria-pressed='true'] {
        border: 0;
        background: var(--ink);
        color: var(--on-ink);
      }
      .filtro:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
      .mais {
        padding: 12px 16px;
        border-top: 1px solid var(--divider);
      }
      .foto {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .foto__quadro {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: 72px;
        height: 72px;
        border-radius: 12px;
        color: var(--muted);
        font-size: 12px;
        object-fit: cover;
      }
      .foto input {
        display: none;
      }
    `,
  ],
  template: `
    <ui-page-header
      data-tutorial="cabecalho"
      heading="Loja"
      subtitle="Cadastre os produtos que aparecem na loja do aluno."
      (helpClick)="tutorialAberto.set(true)"
    >
      <input
        actions
        class="busca"
        type="search"
        inputmode="search"
        autocomplete="off"
        enterkeyhint="search"
        aria-label="Pesquisar produto"
        placeholder="Pesquisar produto"
        (input)="pesquisar($event)"
      />
      <ui-button *appPermission="'loja:editar'" actions size="lg" (click)="novo()">
        Novo produto
      </ui-button>
    </ui-page-header>

    <app-abas-da-loja data-tutorial="abas" />

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          @for (linha of linhasDeEspera; track linha) {
            <ui-skeleton height="88px" />
          }
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar os produtos"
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
                <h2 class="titulo" id="titulo-da-lista">Produtos</h2>
                <p class="subtitulo">{{ contagem() }}</p>
              </div>
              <div class="filtros" role="group" aria-label="Filtrar por categoria">
                @for (filtro of filtros(); track filtro.id) {
                  <button
                    type="button"
                    class="filtro"
                    [attr.aria-pressed]="store.filtro().categoriaId === filtro.id"
                    (click)="store.filtrar({ categoriaId: filtro.id })"
                  >
                    {{ filtro.nome }}
                  </button>
                }
              </div>
            </div>
            @if (linhas().length === 0) {
              <ui-empty-state
                [heading]="
                  store.total() === 0 ? 'Nenhum produto cadastrado' : 'Nenhum produto encontrado'
                "
                [description]="
                  store.total() === 0
                    ? 'Cadastre o primeiro produto da loja.'
                    : 'Mude a busca ou a categoria.'
                "
                [icon]="true"
              >
                <ui-button *appPermission="'loja:editar'" actions (click)="novo()">
                  Novo produto
                </ui-button>
              </ui-empty-state>
            } @else {
              <ui-table label="Produtos" minWidth="560px" [columns]="colunas" [rows]="linhas()">
                <ng-template uiTableCell="nome" let-linha>
                  <span class="item">
                    @if (linha.fotoUrl) {
                      <img class="item__quadro" alt="" [src]="linha.fotoUrl" />
                    } @else {
                      <span class="item__quadro" [style.background-color]="linha.quadro"></span>
                    }
                    <span>
                      <b>{{ linha.nome }}</b>
                      <div class="item__detalhe">{{ linha.categoria }}</div>
                    </span>
                  </span>
                </ng-template>
                <ng-template uiTableCell="estoque" let-linha>
                  <b>{{ linha.estoque }}</b>
                </ng-template>
                <ng-template uiTableCell="situacao" let-linha>
                  <ui-badge [variant]="linha.tom">{{ linha.situacao }}</ui-badge>
                </ng-template>
                <ng-template uiTableCell="acoes" let-linha>
                  <ui-button
                    *appPermission="'loja:editar'"
                    variant="outline"
                    size="sm"
                    (click)="editar(linha.produto)"
                  >
                    Editar
                  </ui-button>
                </ng-template>
              </ui-table>
              @if (store.proximoCursor()) {
                <div class="mais">
                  <ui-button variant="outline" (click)="store.carregarMais()">Ver mais</ui-button>
                </div>
              }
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
                {{ editando() ? 'Editar produto' : 'Novo produto' }}
              </h2>
              <form class="campos" [formGroup]="form" (ngSubmit)="salvar()">
                <div class="rotulado">
                  <label for="produto-nome">Nome do produto</label>
                  <input
                    #campoDoNome
                    id="produto-nome"
                    class="campo"
                    autocomplete="off"
                    enterkeyhint="next"
                    maxlength="120"
                    formControlName="nome"
                  />
                </div>
                <div class="linha-de-campos">
                  <div class="rotulado" style="flex: 1 1 140px">
                    <span class="rotulo">Categoria</span>
                    <ui-select
                      ariaLabel="Categoria"
                      [options]="opcoesDeCategoria()"
                      [value]="categoriaEscolhida()"
                      (valueChange)="categoriaId.set($event)"
                    />
                  </div>
                  <div class="rotulado" style="flex: 1 1 120px">
                    <label for="produto-sku">Código (SKU)</label>
                    <input
                      id="produto-sku"
                      class="campo"
                      autocomplete="off"
                      autocapitalize="characters"
                      enterkeyhint="next"
                      maxlength="40"
                      formControlName="sku"
                    />
                  </div>
                </div>
                <div class="linha-de-campos">
                  <div class="rotulado" style="flex: 1 1 110px">
                    <label for="produto-preco">Preço (R$)</label>
                    <input id="produto-preco" class="campo" appBrl formControlName="preco" />
                  </div>
                  <div class="rotulado" style="flex: 1 1 110px">
                    <label for="produto-custo">Custo (R$)</label>
                    <input id="produto-custo" class="campo" appBrl formControlName="custo" />
                  </div>
                  <div class="rotulado" style="flex: 1 1 90px">
                    <label for="produto-estoque">Estoque</label>
                    <input
                      id="produto-estoque"
                      class="campo"
                      inputmode="numeric"
                      autocomplete="off"
                      enterkeyhint="next"
                      maxlength="7"
                      formControlName="estoque"
                    />
                  </div>
                </div>
                @if (editando()) {
                  <div class="rotulado">
                    <label for="produto-minimo">Estoque mínimo</label>
                    <input
                      id="produto-minimo"
                      class="campo"
                      inputmode="numeric"
                      autocomplete="off"
                      enterkeyhint="next"
                      maxlength="7"
                      formControlName="estoqueMinimo"
                    />
                  </div>
                }
                <div class="rotulado">
                  <label for="produto-descricao">Descrição</label>
                  <input
                    id="produto-descricao"
                    class="campo"
                    autocomplete="off"
                    enterkeyhint="done"
                    maxlength="500"
                    formControlName="descricao"
                  />
                </div>
                <div class="foto">
                  @if (foto()?.url; as url) {
                    <img class="foto__quadro" alt="Foto do produto" [src]="url" />
                  } @else {
                    <span
                      class="foto__quadro"
                      [style.background-color]="corDaFoto()"
                      [style.color]="textoDaFoto()"
                      >Foto</span
                    >
                  }
                  <input
                    #arquivo
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="Arquivo da foto"
                    (change)="enviarFoto($event)"
                  />
                  <ui-button
                    variant="outline"
                    [loading]="store.enviandoFoto()"
                    (click)="arquivo.click()"
                  >
                    Enviar foto
                  </ui-button>
                </div>
                <div class="chave">
                  <span>Aparece no app do aluno</span>
                  <ui-toggle
                    label="Aparece no app do aluno"
                    [hideLabel]="true"
                    [(checked)]="apareceNoApp"
                  />
                </div>
                <div class="chave">
                  <span>Avisar quando o estoque for baixo</span>
                  <ui-toggle
                    label="Avisar quando o estoque for baixo"
                    [hideLabel]="true"
                    [(checked)]="avisarEstoqueBaixo"
                  />
                </div>
                @if (editando()) {
                  <div class="chave">
                    <span>Produto ativo</span>
                    <ui-toggle label="Produto ativo" [hideLabel]="true" [(checked)]="ativo" />
                  </div>
                }
                @if (erro()) {
                  <p class="erro" role="alert">{{ erro() }}</p>
                }
                <div class="botoes">
                  <ui-button variant="accent" type="submit" [loading]="store.salvando()">
                    Salvar produto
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
  `,
})
export class ProdutosPage {
  protected readonly store = inject(ProdutosStore);
  private readonly toast = inject(ToastService);
  private readonly campoDoNome = viewChild<ElementRef<HTMLInputElement>>('campoDoNome');

  protected readonly colunas = COLUNAS;
  protected readonly linhasDeEspera = [1, 2, 3];
  protected readonly tutorial = TUTORIAL_PRODUTOS;
  protected readonly tutorialAberto = signal(false);
  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode('loja:editar');

  protected readonly editando = signal<Produto | null>(null);
  protected readonly categoriaId = signal('');
  protected readonly foto = signal<{ chave: string; url: string | null } | null>(null);
  protected readonly apareceNoApp = signal(true);
  protected readonly avisarEstoqueBaixo = signal(true);
  protected readonly ativo = signal(true);
  protected readonly erro = signal<string | null>(null);

  protected readonly form = new FormGroup({
    nome: new FormControl('', { nonNullable: true }),
    sku: new FormControl('', { nonNullable: true }),
    preco: new FormControl<Centavos | null>(null),
    custo: new FormControl<Centavos | null>(null),
    estoque: new FormControl('', { nonNullable: true }),
    estoqueMinimo: new FormControl('', { nonNullable: true }),
    descricao: new FormControl('', { nonNullable: true }),
  });

  protected readonly filtros = computed(() => [
    { id: null as string | null, nome: 'Todos' },
    ...this.store
      .categorias()
      .filter((categoria) => categoria.ativa)
      .map(({ id, nome }) => ({ id: id as string | null, nome })),
  ]);
  protected readonly opcoesDeCategoria = computed<SelectOption[]>(() =>
    this.store.categorias().map(({ id, nome }) => ({ value: id, label: nome })),
  );
  /** Sem escolha, a primeira categoria. */
  protected readonly categoriaEscolhida = computed(
    () => this.categoriaId() || (this.store.categorias()[0]?.id ?? ''),
  );
  protected readonly corDaFoto = computed(() => {
    const categoria = this.store.categorias().find((c) => c.id === this.categoriaEscolhida());
    return corDaCategoria(categoria?.cor ?? 'verde');
  });
  /** Cor livre (hex) da categoria: o texto vai para tinta ou branco, o de maior contraste. */
  protected readonly textoDaFoto = computed(() => {
    const cor = this.corDaFoto();
    if (!cor.startsWith('#')) return cssVar('ink');
    try {
      return accentContrast(cor);
    } catch {
      return cssVar('ink');
    }
  });
  protected readonly contagem = computed(
    () => `${this.store.produtos().length} de ${this.store.total()} produtos`,
  );
  protected readonly linhas = computed(() =>
    this.store.produtos().map((produto) => ({
      id: produto.id,
      produto,
      nome: produto.nome,
      categoria: produto.categoriaNome,
      fotoUrl: produto.fotoUrl,
      quadro: produto.ativo ? corDaCategoria(produto.cor) : COR_DO_INATIVO,
      preco: reais(produto.precoCentavos),
      estoque: produto.estoque,
      situacao: SITUACAO_DO_PRODUTO[produto.situacao].texto,
      tom: SITUACAO_DO_PRODUTO[produto.situacao].tom,
    })),
  );

  constructor() {
    this.store.carregar();
  }

  protected pesquisar(evento: Event): void {
    this.store.filtrar({ busca: (evento.target as HTMLInputElement).value });
  }

  protected novo(): void {
    this.limpar();
    this.campoDoNome()?.nativeElement.focus();
  }

  protected limpar(): void {
    this.editando.set(null);
    this.categoriaId.set('');
    this.foto.set(null);
    this.apareceNoApp.set(true);
    this.avisarEstoqueBaixo.set(true);
    this.ativo.set(true);
    this.erro.set(null);
    this.form.reset();
  }

  protected editar(produto: Produto): void {
    this.erro.set(null);
    this.editando.set(produto);
    this.categoriaId.set(produto.categoriaId);
    this.foto.set(produto.fotoChave ? { chave: produto.fotoChave, url: produto.fotoUrl } : null);
    this.apareceNoApp.set(produto.apareceNoApp);
    this.avisarEstoqueBaixo.set(produto.avisarEstoqueBaixo);
    this.ativo.set(produto.ativo);
    this.form.setValue({
      nome: produto.nome,
      sku: produto.sku,
      preco: produto.precoCentavos as Centavos,
      custo: produto.custoCentavos as Centavos,
      estoque: String(produto.estoque),
      estoqueMinimo: String(produto.estoqueMinimo),
      descricao: produto.descricao,
    });
    this.campoDoNome()?.nativeElement.focus();
  }

  protected enviarFoto(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (!arquivo) {
      return;
    }
    this.store.enviarFoto(arquivo).subscribe({
      next: (foto) => this.foto.set(foto),
      error: (falha: unknown) =>
        this.erro.set(mensagemDaApi(falha, 'Não foi possível enviar a foto.')),
    });
  }

  protected salvar(): void {
    const valores = this.form.getRawValue();
    const categoriaId = this.categoriaEscolhida();
    const inteiro = /^\d+$/;
    const editado = this.editando();
    const problema = !valores.nome.trim()
      ? 'Informe o nome do produto.'
      : !categoriaId
        ? 'Cadastre uma categoria antes do produto.'
        : !valores.sku.trim()
          ? 'Informe o código (SKU).'
          : !valores.preco
            ? 'Informe o preço.'
            : !inteiro.test(valores.estoque)
              ? 'Informe o estoque.'
              : editado && !inteiro.test(valores.estoqueMinimo)
                ? 'Informe o estoque mínimo.'
                : null;
    this.erro.set(problema);
    if (problema) {
      return;
    }
    const dados = {
      nome: valores.nome.trim(),
      categoriaId,
      sku: valores.sku.trim(),
      precoCentavos: valores.preco as number,
      custoCentavos: valores.custo ?? 0,
      estoque: Number(valores.estoque),
      descricao: valores.descricao.trim(),
      fotoChave: this.foto()?.chave ?? null,
      apareceNoApp: this.apareceNoApp(),
      avisarEstoqueBaixo: this.avisarEstoqueBaixo(),
      ativo: this.ativo(),
    };
    const pedido = editado
      ? this.store.editar(editado.id, {
          ...dados,
          estoqueMinimo: Number(valores.estoqueMinimo),
          estoqueAnterior: editado.estoque,
        })
      : this.store.criar(dados);
    pedido.subscribe({
      next: () => {
        this.limpar();
        this.toast.show({ message: 'Produto salvo.', tone: 'success' });
      },
      error: (falha: unknown) =>
        this.erro.set(mensagemDaApi(falha, 'Não foi possível salvar o produto.')),
    });
  }
}

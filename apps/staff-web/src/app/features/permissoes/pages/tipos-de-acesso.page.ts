import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { KeyboardSafe, mensagemVisivel, Permission } from '@gymos/shared-forms';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  FieldControl,
  Modal,
  NoPermissionState,
  PageHeader,
  PermissionMatrix,
  Skeleton,
  ToastService,
  TutorialOverlay,
} from '@gymos/ui';
import {
  CHAVE_ADMINISTRADOR,
  CHAVE_SEM_ACESSO,
} from '../../../core/tipos-de-acesso/tipos-de-acesso.api';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { AbasDePermissoes } from '../components/abas-de-permissoes';
import { TiposDeAcessoStore } from '../data-access/tipos-de-acesso.store';
import { comArtigo, textoDeConfiguracoes, textoDeFuncionarios } from '../utils/matriz';
import { TUTORIAL_PERMISSOES } from '../utils/tutorial';

/** Tipos de acesso e a matriz de permissões (`/permissoes`, `Permissoes.html`). */
@Component({
  selector: 'app-tipos-de-acesso-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [TiposDeAcessoStore],
  imports: [
    ReactiveFormsModule,
    PageHeader,
    Button,
    Badge,
    Field,
    FieldControl,
    Modal,
    PermissionMatrix,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    KeyboardSafe,
    Permission,
    AbasDePermissoes,
  ],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 22px;
    }
    ui-modal,
    ui-tutorial-overlay {
      display: contents;
    }
    .corpo {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      align-items: flex-start;
    }
    aside {
      display: flex;
      flex: 0 0 250px;
      flex-direction: column;
      gap: 10px;
      padding: 18px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
      box-sizing: border-box;
    }
    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: var(--font-weight-bold);
    }
    aside h2 {
      margin-bottom: 4px;
    }
    .tipo {
      display: block;
      width: 100%;
      padding: 12px 14px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface);
      color: var(--ink);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .tipo[aria-pressed='true'] {
      border-color: var(--accent);
      background: color-mix(in srgb, var(--accent) 10%, var(--surface));
    }
    .tipo:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .tipo__nome {
      font-size: 14px;
      font-weight: var(--font-weight-bold);
    }
    .tipo__quantos {
      margin-top: 2px;
      color: var(--muted);
      font-size: 12px;
    }
    .aside__novo {
      margin-top: 6px;
    }
    section {
      flex: 1 1 520px;
      min-width: 0;
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    .matriz__cabecalho {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 18px 20px;
    }
    .matriz__cabecalho p {
      margin: 3px 0 0;
      color: var(--muted);
      font-size: 13px;
    }
    .matriz__nota {
      padding: 14px 16px;
      border-top: 1px solid var(--divider);
      background: var(--page);
      color: var(--muted);
      font-size: 13px;
      line-height: 1.5;
    }
    .matriz__nota b {
      color: var(--ink);
    }
    .matriz__rodape {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding: 14px 16px;
      border-top: 1px solid var(--divider);
    }
    .cartao {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 16px;
    }
    .quem {
      display: flex;
      flex-direction: column;
      gap: 14px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .quem h3 {
      margin: 0 0 4px;
      font-size: 14px;
    }
    .quem p {
      margin: 0;
      color: var(--muted);
      font-size: 13px;
      line-height: 1.5;
    }
    .novo-tipo {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .novo-tipo__campo {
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
    .novo-tipo__campo:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .novo-tipo__campo[aria-invalid='true'] {
      border-color: var(--badge-late-fg);
    }
    .novo-tipo__aviso {
      margin: 0;
      color: var(--badge-late-fg);
      font-size: 13px;
    }
  `,
  template: `
    <ui-page-header
      heading="Permissões"
      subtitle="Defina o que cada tipo de acesso pode ver e fazer no sistema."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button actions size="lg" variant="outline" (click)="abrirQuemTem()">
        Ver quem tem cada acesso
      </ui-button>
    </ui-page-header>

    <app-abas-de-permissoes ativa="tipos" />

    @switch (store.estado()) {
      @case ('carregando') {
        <div class="corpo" aria-busy="true">
          <aside>
            @for (linha of linhasDeEspera; track linha) {
              <ui-skeleton height="52px" />
            }
          </aside>
          <section class="cartao">
            @for (linha of linhasDeEspera; track linha) {
              <ui-skeleton height="40px" />
            }
          </section>
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar os tipos de acesso"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <div class="corpo">
          <aside aria-label="Tipos de acesso" data-tutorial="tipos">
            <h2>Tipos de acesso</h2>
            @for (tipo of store.tipos(); track tipo.id) {
              <button
                type="button"
                class="tipo"
                [attr.aria-pressed]="tipo.id === store.selecionadoId()"
                (click)="store.escolher(tipo.id)"
              >
                <div class="tipo__nome">{{ tipo.nome }}</div>
                <div class="tipo__quantos">{{ quantos(tipo.funcionarios) }}</div>
              </button>
            }
            <div *appPermission="'permissoes:criar'" class="aside__novo">
              <ui-button variant="outline" [block]="true" (click)="abrirNovoTipo()">
                Novo tipo de acesso
              </ui-button>
            </div>
          </aside>

          @if (store.selecionado(); as tipo) {
            <section data-tutorial="matriz">
              <div class="matriz__cabecalho">
                <div>
                  <h2>O que {{ artigo() }} pode fazer</h2>
                  <p>{{ subtitulo() }}</p>
                </div>
                <ui-badge variant="ok">{{ comEsteAcesso() }}</ui-badge>
              </div>
              <ui-permission-matrix
                [label]="'Permissões de ' + tipo.nome"
                [rows]="store.linhas()"
                (rowChange)="store.alterar($event)"
              />
              @if (mostrarNotaDeConfiguracoes()) {
                <div class="matriz__nota">
                  <b>Em Configurações, {{ artigo() }} pode:</b> {{ configuracoes() }}.
                </div>
              }
              @if (!store.somenteLeitura()) {
                <div class="matriz__rodape">
                  <ui-button size="lg" variant="outline" (click)="store.descartar()">
                    Descartar
                  </ui-button>
                  <ui-button
                    size="lg"
                    variant="accent"
                    [loading]="store.salvando()"
                    (click)="salvar()"
                  >
                    Salvar permissões
                  </ui-button>
                </div>
              }
            </section>
          } @else {
            <section class="cartao">
              <ui-empty-state
                heading="Nenhum tipo de acesso"
                description="Crie o primeiro tipo de acesso pelo menu ao lado."
              />
            </section>
          }
        </div>
      }
    }

    <ui-modal
      [open]="quemTemAberto()"
      heading="Quem tem cada acesso"
      (openChange)="aoMudarQuemTem($event)"
    >
      @if (store.carregandoQuemTem()) {
        <ui-skeleton height="120px" />
      } @else if (store.quemTem(); as grupos) {
        <ul class="quem">
          @for (grupo of grupos; track grupo.tipo.id) {
            <li>
              <h3>{{ grupo.tipo.nome }}</h3>
              <p>
                {{ grupo.nomes.length > 0 ? grupo.nomes.join(', ') : 'Ninguém com este acesso.' }}
              </p>
            </li>
          }
        </ul>
      } @else {
        <p class="novo-tipo__aviso" role="alert">Não foi possível carregar a equipe.</p>
      }
      <ui-button footer variant="outline" (click)="fecharQuemTem()">Fechar</ui-button>
    </ui-modal>

    <ui-modal
      [open]="novoTipoAberto()"
      heading="Novo tipo de acesso"
      (openChange)="aoMudarNovoTipo($event)"
    >
      <form
        id="novo-tipo"
        class="novo-tipo"
        appKeyboardSafe
        novalidate
        (submit)="criarTipo($event)"
      >
        <ui-field label="Nome do tipo de acesso" [error]="erroDoNome() ?? undefined">
          <input
            uiFieldControl
            class="novo-tipo__campo"
            autocomplete="off"
            enterkeyhint="done"
            [formControl]="nomeDoTipo"
          />
        </ui-field>
        @if (erroAoCriar()) {
          <p class="novo-tipo__aviso" role="alert">{{ erroAoCriar() }}</p>
        }
      </form>
      <ui-button footer [loading]="store.criando()" (click)="criarTipo($event)">
        Criar tipo
      </ui-button>
      <ui-button footer variant="outline" (click)="novoTipoAberto.set(false)">Cancelar</ui-button>
    </ui-modal>

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class TiposDeAcessoPage {
  protected readonly store = inject(TiposDeAcessoStore);
  private readonly toast = inject(ToastService);

  protected readonly tutorial = TUTORIAL_PERMISSOES;
  protected readonly tutorialAberto = signal(false);
  protected readonly linhasDeEspera = [1, 2, 3, 4, 5, 6];

  protected readonly quemTemAberto = signal(false);
  protected readonly novoTipoAberto = signal(false);
  protected readonly nomeDoTipo = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });
  protected readonly erroAoCriar = signal<string | null>(null);
  private readonly enviado = signal(false);

  protected readonly artigo = computed(() => {
    const tipo = this.store.selecionado();
    return tipo ? comArtigo(tipo.nome, tipo.chave) : '';
  });
  protected readonly subtitulo = computed(() => {
    const chave = this.store.selecionado()?.chave;
    if (chave === CHAVE_ADMINISTRADOR) {
      return 'O administrador tem acesso a tudo e este tipo não se altera.';
    }
    if (chave === CHAVE_SEM_ACESSO) {
      return 'Quem não tem acesso fica só no cadastro e não entra no sistema.';
    }
    return 'Marque o que este tipo de acesso pode ver e alterar em cada módulo.';
  });
  protected readonly comEsteAcesso = computed(() => {
    const quantos = this.store.selecionado()?.funcionarios ?? 0;
    return quantos === 0
      ? 'Nenhum funcionário com este acesso'
      : `${textoDeFuncionarios(quantos)} com este acesso`;
  });
  protected readonly mostrarNotaDeConfiguracoes = computed(
    () => this.store.selecionado()?.chave !== CHAVE_SEM_ACESSO,
  );
  protected readonly configuracoes = computed(() => textoDeConfiguracoes(this.store.rascunho()));
  protected readonly erroDoNome = computed(() => {
    this.enviado();
    return mensagemVisivel(this.nomeDoTipo, this.enviado());
  });

  constructor() {
    this.store.carregar();
  }

  protected quantos(funcionarios: number): string {
    return textoDeFuncionarios(funcionarios);
  }

  protected salvar(): void {
    const requisicao = this.store.salvar();
    if (!requisicao) {
      this.toast.show({ message: 'Nenhuma alteração para salvar.', tone: 'info' });
      return;
    }
    requisicao.subscribe({
      next: () => this.toast.show({ message: 'Permissões salvas.', tone: 'success' }),
      error: (falha: unknown) =>
        this.toast.show({
          message: mensagemDaApi(falha, 'Não foi possível salvar as permissões.'),
          tone: 'error',
        }),
    });
  }

  protected abrirQuemTem(): void {
    this.quemTemAberto.set(true);
    this.store.carregarQuemTem();
  }

  protected fecharQuemTem(): void {
    this.quemTemAberto.set(false);
    this.store.fecharQuemTem();
  }

  protected aoMudarQuemTem(aberto: boolean): void {
    if (!aberto) {
      this.fecharQuemTem();
    }
  }

  protected abrirNovoTipo(): void {
    this.nomeDoTipo.reset('');
    this.enviado.set(false);
    this.erroAoCriar.set(null);
    this.novoTipoAberto.set(true);
  }

  protected aoMudarNovoTipo(aberto: boolean): void {
    this.novoTipoAberto.set(aberto);
  }

  protected criarTipo(evento: Event): void {
    evento.preventDefault();
    this.enviado.set(true);
    const nome = this.nomeDoTipo.value.trim();
    if (nome === '' || this.store.criando()) {
      this.nomeDoTipo.markAsTouched();
      return;
    }
    this.store.criar(nome).subscribe({
      next: () => {
        this.novoTipoAberto.set(false);
        this.toast.show({ message: 'Tipo de acesso criado.', tone: 'success' });
      },
      error: (falha: unknown) =>
        this.erroAoCriar.set(mensagemDaApi(falha, 'Não foi possível criar o tipo de acesso.')),
    });
  }
}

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
import { CATALOGO_POR_CONTEXTO } from '@gymos/shared-templates';
import {
  Button,
  EmptyState,
  ErrorState,
  NoPermissionState,
  PageHeader,
  PhonePreview,
  type PhonePreviewData,
  Select,
  type SelectOption,
  Skeleton,
  Table,
  TableCell,
  type TableColumn,
  ToastService,
  TutorialOverlay,
} from '@gymos/ui';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { AbasDoMarketing } from '../components/abas-do-marketing';
import { JanelaDeAgendamento } from '../components/janela-de-agendamento';
import { MensagensStore } from '../data-access/marketing.store';
import type { CanalDeEnvio, ModeloDeMensagem, Publico } from '../models/marketing';
import {
  chaveDoPublico,
  horaDeAgora,
  TIPO_DO_MODELO,
  tipoPeloPublico,
} from '../utils/apresentacao';
import { ESTILOS_DO_MARKETING } from '../utils/estilos';
import { TUTORIAL_MENSAGENS } from '../utils/tutorial';

const COLUNAS: readonly TableColumn[] = [
  { key: 'nome', label: 'Modelo', width: 'minmax(0, 1.6fr)' },
  { key: 'tipo', label: 'Tipo', width: 'minmax(0, 1fr)' },
  { key: 'publico', label: 'Público', width: 'minmax(0, 1.4fr)' },
  { key: 'uso', label: 'Uso', width: 'minmax(0, 1fr)' },
  { key: 'acoes', label: '', width: '90px' },
];

const CANAIS: readonly SelectOption[] = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'E-mail' },
];

/** Mensagens (`/marketing/mensagens`, `MktMensagens.html`). */
@Component({
  selector: 'app-mensagens-do-marketing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MensagensStore],
  imports: [
    KeyboardSafe,
    Permission,
    PageHeader,
    Button,
    Select,
    Table,
    TableCell,
    PhonePreview,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDoMarketing,
    JanelaDeAgendamento,
  ],
  styles: [
    ESTILOS_DO_MARKETING,
    `
      .editor {
        flex: 1.4 1 460px;
      }
      .previa {
        flex: 1 1 320px;
      }
      .publico {
        flex: 1 1 240px;
      }
      .canal {
        flex: 1 1 140px;
      }
      .rotulo-das-variaveis {
        margin-bottom: 6px;
        color: var(--muted);
        font-size: 12px;
        font-weight: var(--font-weight-semibold);
      }
      .variavel {
        padding: 6px 12px;
        border: 0;
        border-radius: 20px;
        background: var(--badge-ok-bg);
        color: var(--badge-ok-fg);
        font: var(--font-weight-semibold) 13px var(--font);
        cursor: pointer;
      }
      .variavel:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
      :host ::ng-deep .editor .botoes ui-button button {
        min-height: 44px;
      }
    `,
  ],
  template: `
    <ui-page-header
      heading="Marketing"
      subtitle="Modelos de mensagem com dados de cada aluno."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button *appPermission="'marketing:criar'" actions size="lg" (click)="novo()">
        Novo modelo
      </ui-button>
    </ui-page-header>

    <app-abas-do-marketing />

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          <ui-skeleton height="420px" />
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar as mensagens"
          description="Confira a conexão e tente de novo."
          (retry)="carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <div class="colunas">
          <section class="cartao editor" data-tutorial="editor" appKeyboardSafe>
            <h2 class="titulo">Editor de mensagem</h2>
            <div class="campos">
              <div class="rotulado">
                <label for="modelo-nome">Nome do modelo</label>
                <input
                  id="modelo-nome"
                  class="campo"
                  autocomplete="off"
                  enterkeyhint="next"
                  maxlength="60"
                  [value]="nome()"
                  (input)="digitarNome($event)"
                />
              </div>
              <div class="rotulado">
                <label for="modelo-texto">Mensagem</label>
                <textarea
                  #mensagem
                  id="modelo-texto"
                  class="campo"
                  maxlength="1000"
                  [value]="texto()"
                  (input)="digitarTexto($event)"
                ></textarea>
              </div>
              <div>
                <div class="rotulo-das-variaveis">CLIQUE PARA INSERIR NA MENSAGEM</div>
                <div class="botoes">
                  @for (variavel of variaveis; track variavel) {
                    <button type="button" class="variavel" (click)="inserir(variavel)">
                      {{ variavel }}
                    </button>
                  }
                </div>
              </div>
              <div class="linha-de-campos">
                <div class="rotulado publico">
                  <span class="rotulo">Enviar para</span>
                  <ui-select
                    ariaLabel="Enviar para"
                    [options]="opcoesDePublico()"
                    [value]="publicoEscolhido()"
                    (valueChange)="escolherPublico($event)"
                  />
                </div>
                <div class="rotulado canal">
                  <span class="rotulo">Canal</span>
                  <ui-select
                    ariaLabel="Canal"
                    [options]="canais"
                    [value]="canal()"
                    (valueChange)="escolherCanal($event)"
                  />
                </div>
              </div>
              @if (erro()) {
                <p class="erro" role="alert">{{ erro() }}</p>
              }
              <div class="botoes">
                @if (podeEnviar) {
                  <ui-button variant="accent" [loading]="store.processando()" (click)="enviar()">
                    Enviar agora
                  </ui-button>
                  <ui-button
                    variant="outline"
                    [disabled]="store.processando()"
                    (click)="pedirAgendamento()"
                  >
                    Agendar
                  </ui-button>
                }
                @if (podeSalvar()) {
                  <ui-button variant="outline" [disabled]="store.processando()" (click)="salvar()">
                    Salvar modelo
                  </ui-button>
                }
              </div>
            </div>
          </section>

          <section class="cartao previa" data-tutorial="previa">
            <h2 class="titulo">Prévia no WhatsApp</h2>
            <ui-phone-preview [preview]="previa()" />
            @if (erroDaPrevia()) {
              <p class="erro" role="alert">{{ erroDaPrevia() }}</p>
            }
            <p class="nota">
              As variáveis são trocadas pelos dados de cada aluno. Só recebe quem aceitou receber
              mensagens.
            </p>
          </section>
        </div>

        <section class="lista" data-tutorial="modelos" aria-labelledby="titulo-dos-modelos">
          <div class="lista__topo">
            <h2 class="titulo titulo--com-subtitulo" id="titulo-dos-modelos">Modelos salvos</h2>
            <p class="subtitulo">{{ contagem() }}</p>
          </div>
          @if (linhas().length === 0) {
            <ui-empty-state
              heading="Nenhum modelo salvo"
              description="Escreva a mensagem e salve para usar de novo."
              [icon]="true"
            />
          } @else {
            <ui-table label="Modelos salvos" minWidth="640px" [columns]="colunas" [rows]="linhas()">
              <ng-template uiTableCell="nome" let-linha>
                <b>{{ linha.nome }}</b>
              </ng-template>
              <ng-template uiTableCell="acoes" let-linha>
                <ui-button variant="outline" size="sm" (click)="usar(linha.modelo)">Usar</ui-button>
              </ng-template>
            </ui-table>
          }
        </section>
      }
    }

    <app-janela-de-agendamento
      [aberta]="agendando()"
      (confirmou)="enviar($event)"
      (cancelou)="agendando.set(false)"
    />
    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class MensagensPage {
  protected readonly store = inject(MensagensStore);
  private readonly toast = inject(ToastService);
  private readonly permissoes = inject(PERMISSION_CHECKER);
  private readonly campo = viewChild<ElementRef<HTMLTextAreaElement>>('mensagem');

  protected readonly colunas = COLUNAS;
  protected readonly canais = CANAIS;
  protected readonly variaveis = CATALOGO_POR_CONTEXTO.marketing.map((nome) => `{${nome}}`);
  protected readonly tutorial = TUTORIAL_MENSAGENS;
  protected readonly tutorialAberto = signal(false);
  protected readonly podeEnviar = this.permissoes.pode('marketing:criar');
  private readonly podeEditar = this.permissoes.pode('marketing:editar');

  private readonly modeloId = signal<string | null>(null);
  protected readonly nome = signal('');
  protected readonly texto = signal('');
  private readonly publico = signal<Publico | null>(null);
  protected readonly canal = signal<CanalDeEnvio>('whatsapp');
  protected readonly agendando = signal(false);
  protected readonly erro = signal<string | null>(null);
  private readonly hora = horaDeAgora();

  protected readonly podeSalvar = computed(() =>
    this.modeloId() ? this.podeEditar : this.podeEnviar,
  );
  /** Os cinco da API mais o do modelo em uso, quando os dias são outros. */
  private readonly publicos = computed(() => {
    const opcoes = this.store.publicos().map(({ publico, nome, elegiveis }) => ({
      publico,
      chave: chaveDoPublico(publico),
      rotulo: `${nome} · ${elegiveis} ${this.unidade(publico, elegiveis)}`,
    }));
    const escolhido = this.publico();
    if (escolhido && !opcoes.some((opcao) => opcao.chave === chaveDoPublico(escolhido))) {
      const doModelo = this.store
        .modelos()
        .find((modelo) => chaveDoPublico(modelo.publico) === chaveDoPublico(escolhido));
      opcoes.push({
        publico: escolhido,
        chave: chaveDoPublico(escolhido),
        rotulo: doModelo?.publicoNome ?? 'Público do modelo',
      });
    }
    return opcoes;
  });
  protected readonly opcoesDePublico = computed<SelectOption[]>(() =>
    this.publicos().map(({ chave, rotulo }) => ({ value: chave, label: rotulo })),
  );
  protected readonly publicoEscolhido = computed(() => {
    const publico = this.publico();
    return publico ? chaveDoPublico(publico) : '';
  });
  protected readonly previa = computed<PhonePreviewData>(() => ({
    kind: 'whatsapp',
    message: this.store.previa(),
    time: this.hora,
  }));
  protected readonly erroDaPrevia = computed(() => {
    const falha = this.store.erroDaPrevia();
    return falha ? mensagemDaApi(falha, 'Não foi possível montar a prévia.') : null;
  });
  protected readonly contagem = computed(() => {
    const total = this.store.modelos().length;
    return `${total} ${total === 1 ? 'modelo' : 'modelos'}`;
  });
  protected readonly linhas = computed(() =>
    this.store.modelos().map((modelo) => ({
      id: modelo.id,
      modelo,
      nome: modelo.nome,
      tipo: TIPO_DO_MODELO[modelo.tipo],
      publico: modelo.publicoNome,
      uso: `Usado ${modelo.usos}x`,
    })),
  );

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.store.carregar(() => {
      const primeiro = this.store.modelos()[0];
      if (primeiro) {
        this.usar(primeiro);
      } else {
        this.publico.set(this.store.publicos()[0]?.publico ?? null);
      }
    });
  }

  protected usar(modelo: ModeloDeMensagem): void {
    this.modeloId.set(modelo.id);
    this.nome.set(modelo.nome);
    this.texto.set(modelo.texto);
    this.publico.set(modelo.publico);
    this.erro.set(null);
    this.atualizarPrevia();
  }

  protected novo(): void {
    this.modeloId.set(null);
    this.nome.set('');
    this.texto.set('');
    this.erro.set(null);
    this.atualizarPrevia();
  }

  protected digitarNome(evento: Event): void {
    this.nome.set((evento.target as HTMLInputElement).value);
  }

  protected digitarTexto(evento: Event): void {
    this.texto.set((evento.target as HTMLTextAreaElement).value);
    this.atualizarPrevia();
  }

  /** Insere a variável na posição do cursor (no lugar do trecho selecionado). */
  protected inserir(variavel: string): void {
    const campo = this.campo()?.nativeElement;
    if (!campo) {
      return;
    }
    campo.setRangeText(variavel, campo.selectionStart, campo.selectionEnd, 'end');
    campo.focus();
    this.texto.set(campo.value);
    this.atualizarPrevia();
  }

  protected escolherPublico(chave: string): void {
    const opcao = this.publicos().find((item) => item.chave === chave);
    if (opcao) {
      this.publico.set(opcao.publico);
      this.atualizarPrevia();
    }
  }

  protected escolherCanal(canal: string): void {
    this.canal.set(canal === 'email' ? 'email' : 'whatsapp');
    this.atualizarPrevia();
  }

  protected pedirAgendamento(): void {
    if (this.validar()) {
      this.agendando.set(true);
    }
  }

  protected enviar(agendarPara?: string): void {
    this.agendando.set(false);
    const publico = this.validar();
    if (!publico) {
      return;
    }
    const modeloId = this.modeloId();
    this.store
      .enviar({
        texto: this.texto(),
        publico,
        canal: this.canal(),
        ...(modeloId ? { modeloId } : {}),
        ...(agendarPara ? { agendarPara } : {}),
      })
      .subscribe({
        next: () =>
          this.toast.show({
            message: agendarPara ? 'Envio agendado.' : 'Envio na fila.',
            tone: 'success',
          }),
        error: (falha: unknown) => this.erro.set(mensagemDaApi(falha, 'Não foi possível enviar.')),
      });
  }

  protected salvar(): void {
    const publico = this.validar();
    if (!publico) {
      return;
    }
    const nome = this.nome().trim();
    if (!nome) {
      this.erro.set('Informe o nome do modelo.');
      return;
    }
    const id = this.modeloId();
    const tipo =
      this.store.modelos().find((modelo) => modelo.id === id)?.tipo ?? tipoPeloPublico(publico);
    this.store.salvarModelo({ nome, tipo, texto: this.texto(), publico }, id).subscribe({
      next: (salvo) => {
        this.modeloId.set(salvo.id);
        this.toast.show({ message: 'Modelo salvo.', tone: 'success' });
      },
      error: (falha: unknown) =>
        this.erro.set(mensagemDaApi(falha, 'Não foi possível salvar o modelo.')),
    });
  }

  private unidade(publico: Publico, total: number): string {
    const singular = publico.tipo === 'leads' ? 'contato' : 'aluno';
    return total === 1 ? singular : `${singular}s`;
  }

  private atualizarPrevia(): void {
    this.store.atualizarPrevia({
      texto: this.texto(),
      canal: this.canal(),
      publico: this.publico(),
    });
  }

  /** Devolve o público quando dá para seguir; senão, mostra o que falta. */
  private validar(): Publico | null {
    const publico = this.publico();
    let erro: string | null = null;
    if (!this.texto().trim()) {
      erro = 'Escreva a mensagem.';
    } else if (!publico) {
      erro = 'Escolha o público.';
    }
    this.erro.set(erro);
    return erro ? null : publico;
  }
}

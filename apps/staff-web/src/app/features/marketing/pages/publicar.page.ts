import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { KeyboardSafe, PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import {
  Badge,
  Button,
  ErrorState,
  NoPermissionState,
  PageHeader,
  PhonePreview,
  type PhonePreviewData,
  Skeleton,
  ToastService,
  Toggle,
  TutorialOverlay,
} from '@gymos/ui';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { AbasDoMarketing } from '../components/abas-do-marketing';
import { JanelaDeAgendamento } from '../components/janela-de-agendamento';
import { PublicarStore } from '../data-access/marketing.store';
import type {
  Canal,
  ChaveDoCanal,
  ChaveDoModelo,
  DadosDaPublicacao,
  Publicacao,
} from '../models/marketing';
import { descricaoDoCanal, ESTADO_DA_CONEXAO } from '../utils/apresentacao';
import { ESTILOS_DO_MARKETING } from '../utils/estilos';
import { TUTORIAL_PUBLICAR } from '../utils/tutorial';

const TIPOS_DE_IMAGEM = ['image/png', 'image/jpeg'];

/** Publicar (`/marketing/publicar`, `MktPublicar.html`). */
@Component({
  selector: 'app-publicar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PublicarStore],
  imports: [
    KeyboardSafe,
    Permission,
    PageHeader,
    Button,
    Badge,
    Toggle,
    PhonePreview,
    Skeleton,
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
      .lateral {
        flex: 1 1 340px;
      }
      .editor .campos {
        gap: 14px;
      }
      .passo {
        margin-bottom: 8px;
      }
      .modelos {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .modelo {
        flex: 1 1 90px;
        padding: 11px;
        border: 1px solid var(--border);
        border-radius: 12px;
        background: var(--surface);
        color: var(--ink);
        font: var(--font-weight-semibold) 12px var(--font);
        text-align: left;
        cursor: pointer;
      }
      .modelo[aria-checked='true'] {
        padding: 10px;
        border: 2px solid var(--accent);
      }
      .modelo:focus-visible,
      .canal__nome:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
      .modelo__cor {
        display: block;
        height: 70px;
        margin-bottom: 6px;
        border-radius: 8px;
      }
      .titulo-da-arte {
        flex: 1 1 240px;
      }
      .texto-da-arte {
        flex: 1 1 200px;
      }
      .canais {
        margin: -6px 0 0;
        padding: 0;
        list-style: none;
      }
      .canal {
        padding: 12px 0;
        border-top: 1px solid var(--divider);
      }
      .canal__linha {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .canal__letra {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: 38px;
        height: 38px;
        border-radius: 10px;
        background: var(--badge-off-bg);
        font-weight: var(--font-weight-bold);
      }
      .canal__texto {
        flex: 1;
        min-width: 0;
      }
      .canal__nome {
        padding: 0;
        border: 0;
        background: none;
        color: var(--ink);
        font: var(--font-weight-bold) 14px var(--font);
        cursor: pointer;
      }
      .canal__descricao {
        color: var(--muted);
        font-size: 12px;
      }
      .canal__legenda {
        margin-top: 10px;
      }
      .publicar {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 14px;
      }
      .publicar ui-button:first-child {
        flex: 1;
      }
      :host ::ng-deep .publicar ui-button button {
        width: 100%;
        min-height: 46px;
      }
      .pendente {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        padding: 10px 0;
        border-top: 1px solid var(--divider);
        font-size: 14px;
      }
      .pendente b {
        flex: 1;
        min-width: 180px;
      }
    `,
  ],
  template: `
    <div data-tutorial="cabecalho">
      <ui-page-header
        heading="Marketing"
        subtitle="Crie uma arte com a identidade da academia e publique em vários canais."
        (helpClick)="tutorialAberto.set(true)"
      >
        <ui-button actions variant="outline" size="lg" (click)="conectar()">
          Conectar redes sociais
        </ui-button>
        <ui-button *appPermission="'marketing:criar'" actions size="lg" (click)="nova()">
          Nova publicação
        </ui-button>
      </ui-page-header>
    </div>

    <app-abas-do-marketing data-tutorial="abas" />

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          <ui-skeleton height="420px" />
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar o marketing"
          description="Confira a conexão e tente de novo."
          (retry)="carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <div class="colunas">
          <section class="cartao editor" data-tutorial="arte" appKeyboardSafe>
            <h2 class="titulo">Criar publicação</h2>
            <div class="campos">
              <div>
                <div class="rotulo passo">1. Escolha um modelo</div>
                <div class="modelos" role="radiogroup" aria-label="Escolha um modelo">
                  @for (opcao of store.modelos(); track opcao.chave) {
                    <button
                      type="button"
                      role="radio"
                      class="modelo"
                      [attr.aria-checked]="modelo() === opcao.chave"
                      (click)="modelo.set(opcao.chave)"
                    >
                      <span class="modelo__cor" [style.background-color]="opcao.cor"></span>
                      {{ opcao.nome }}
                    </button>
                  }
                </div>
              </div>
              <div class="linha-de-campos">
                <div class="rotulado titulo-da-arte">
                  <label for="arte-titulo">Título da arte</label>
                  <input
                    id="arte-titulo"
                    class="campo"
                    autocomplete="off"
                    enterkeyhint="next"
                    maxlength="80"
                    [value]="titulo()"
                    (input)="titulo.set(valor($event))"
                  />
                </div>
                <div class="rotulado texto-da-arte">
                  <label for="arte-texto">Texto da arte</label>
                  <input
                    id="arte-texto"
                    class="campo"
                    autocomplete="off"
                    enterkeyhint="next"
                    maxlength="120"
                    [value]="texto()"
                    (input)="texto.set(valor($event))"
                  />
                </div>
              </div>
              <div class="rotulado">
                <label for="arte-legenda">Legenda</label>
                <input
                  id="arte-legenda"
                  class="campo"
                  autocomplete="off"
                  enterkeyhint="done"
                  maxlength="2000"
                  [value]="legenda()"
                  (input)="legenda.set(valor($event))"
                />
              </div>
              <div class="botoes">
                <ui-button
                  variant="outline"
                  [loading]="store.enviandoImagem()"
                  (click)="arquivo.click()"
                >
                  Trocar imagem
                </ui-button>
                <input
                  #arquivo
                  type="file"
                  accept="image/png,image/jpeg"
                  aria-label="Imagem da arte"
                  hidden
                  (change)="trocarImagem($event)"
                />
                <ui-button variant="outline" (click)="usarIdentidade.set(!usarIdentidade())">
                  Usar logo e cores da academia
                </ui-button>
                <ui-button
                  *appPermission="'marketing:criar'"
                  variant="outline"
                  [loading]="store.sugerindo()"
                  (click)="sugerir()"
                >
                  Sugerir legenda com IA
                </ui-button>
              </div>
              @if (!usarIdentidade()) {
                <p class="subtitulo" role="status">
                  Identidade da academia desligada: a arte usa a cor do modelo.
                </p>
              }
              @if (imagem(); as nome) {
                <p class="subtitulo">Imagem de fundo: {{ nome.nome }}</p>
              }
            </div>
          </section>

          <div class="coluna lateral">
            <section class="cartao" data-tutorial="previa">
              <h2 class="titulo">Prévia</h2>
              <ui-phone-preview [preview]="previa()" [accent]="corDaPrevia()" />
            </section>

            <section class="cartao" data-tutorial="canais">
              <h2 class="titulo">Publicar em</h2>
              <ul class="canais">
                @for (linha of linhasDosCanais(); track linha.canal) {
                  <li class="canal">
                    <div class="canal__linha">
                      <span class="canal__letra" aria-hidden="true">{{ linha.letra }}</span>
                      <div class="canal__texto">
                        <button
                          type="button"
                          class="canal__nome"
                          [attr.aria-expanded]="ajustando() === linha.canal"
                          [attr.aria-label]="'Ajustar a legenda do ' + linha.nome"
                          (click)="ajustar(linha.canal)"
                        >
                          {{ linha.nome }}
                        </button>
                        <div class="canal__descricao">
                          {{ linha.descricao }}
                          @if (!linha.conectado) {
                            · <a href="/configuracoes" (click)="conectar($event)">Configurações</a>
                          }
                        </div>
                      </div>
                      <ui-badge [variant]="linha.etiqueta.tom">{{ linha.etiqueta.texto }}</ui-badge>
                      <ui-toggle
                        [label]="'Publicar no ' + linha.nome"
                        [hideLabel]="true"
                        [disabled]="!linha.conectado"
                        [checked]="linha.marcado"
                        (checkedChange)="marcar(linha.canal, $event)"
                      />
                    </div>
                    @if (ajustando() === linha.canal) {
                      <div class="rotulado canal__legenda">
                        <label [for]="'legenda-' + linha.canal">
                          Legenda só do {{ linha.nome }}
                        </label>
                        <input
                          class="campo"
                          autocomplete="off"
                          enterkeyhint="done"
                          maxlength="2000"
                          placeholder="Vazio: usa a legenda geral"
                          [id]="'legenda-' + linha.canal"
                          [value]="linha.legenda"
                          (input)="definirLegenda(linha.canal, valor($event))"
                        />
                      </div>
                    }
                  </li>
                }
              </ul>
              @if (erro()) {
                <p class="erro" role="alert">{{ erro() }}</p>
              }
              @if (aviso()) {
                <p class="nota" role="status">{{ aviso() }}</p>
              }
              @if (podePublicar) {
                <div class="publicar">
                  <ui-button variant="accent" [loading]="store.processando()" (click)="publicar()">
                    Publicar agora
                  </ui-button>
                  <ui-button
                    variant="outline"
                    [disabled]="store.processando()"
                    (click)="pedirAgendamento()"
                  >
                    Agendar
                  </ui-button>
                </div>
              }
              <p class="nota">
                Uma arte, três canais. Você pode ajustar a legenda de cada canal antes de publicar.
              </p>
            </section>
          </div>
        </div>

        @if (store.pendentes().length > 0) {
          <section class="cartao">
            <h2 class="titulo">Aguardando aprovação</h2>
            @for (item of store.pendentes(); track item.id) {
              <div class="pendente">
                <b>{{ item.titulo }}</b>
                <a [href]="item.arteFeedUrl" target="_blank" rel="noopener">Ver arte</a>
                <ui-button
                  variant="accent"
                  size="sm"
                  [disabled]="store.processando()"
                  (click)="decidir(item.id, 'aprovar')"
                >
                  Aprovar
                </ui-button>
                <ui-button
                  variant="outline"
                  size="sm"
                  [disabled]="store.processando()"
                  (click)="decidir(item.id, 'recusar')"
                >
                  Recusar
                </ui-button>
              </div>
            }
          </section>
        }
      }
    }

    <app-janela-de-agendamento
      [aberta]="agendando()"
      (confirmou)="publicar($event)"
      (cancelou)="agendando.set(false)"
    />
    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class PublicarPage {
  protected readonly store = inject(PublicarStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly permissoes = inject(PERMISSION_CHECKER);

  protected readonly tutorial = TUTORIAL_PUBLICAR;
  protected readonly tutorialAberto = signal(false);
  protected readonly podePublicar = this.permissoes.pode('marketing:criar');
  private readonly podeEditar = this.permissoes.pode('marketing:editar');

  protected readonly modelo = signal<ChaveDoModelo>('promocao_do_mes');
  protected readonly titulo = signal('');
  protected readonly texto = signal('');
  protected readonly legenda = signal('');
  private readonly legendas = signal<Partial<Record<ChaveDoCanal, string>>>({});
  private readonly canaisMarcados = signal<readonly ChaveDoCanal[]>([]);
  protected readonly ajustando = signal<ChaveDoCanal | null>(null);
  protected readonly imagem = signal<{ chave: string; nome: string } | null>(null);
  protected readonly usarIdentidade = signal(true);
  protected readonly agendando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  /** O que já foi gravado nesta tela e ainda não saiu: a nova tentativa edita o mesmo. */
  private readonly rascunhoId = signal<string | null>(null);

  protected readonly linhasDosCanais = computed(() =>
    this.store.canais().map((canal: Canal) => {
      const conectado = canal.estado === 'conectado';
      return {
        canal: canal.canal,
        nome: canal.nome,
        letra: canal.nome.charAt(0),
        descricao: descricaoDoCanal(canal),
        etiqueta: ESTADO_DA_CONEXAO[canal.estado],
        conectado,
        marcado: conectado && this.canaisMarcados().includes(canal.canal),
        legenda: this.legendas()[canal.canal] ?? '',
      };
    }),
  );

  protected readonly previa = computed<PhonePreviewData>(() => {
    const conta = this.store.canais().find((canal) => canal.canal === 'instagram')?.contaNome;
    return {
      kind: 'post',
      account: conta?.replace(/^@/, '') ?? 'sua academia',
      headline: this.titulo() || 'Título da arte',
      subline: this.texto(),
      caption: this.legenda(),
    };
  });

  /** Sem a identidade da academia, a arte usa a cor do modelo. */
  protected readonly corDaPrevia = computed(() =>
    this.usarIdentidade()
      ? undefined
      : this.store.modelos().find((modelo) => modelo.chave === this.modelo())?.cor,
  );

  constructor() {
    this.carregar();
    if (this.podeEditar) {
      this.store.carregarPendentes();
    }
  }

  protected carregar(): void {
    this.store.carregar((canais) =>
      this.canaisMarcados.set(
        canais.filter((canal) => canal.estado === 'conectado').map((canal) => canal.canal),
      ),
    );
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  /** As contas são conectadas no bloco de redes das Configurações do sistema. */
  protected conectar(evento?: Event): void {
    evento?.preventDefault();
    void this.router.navigate(['/configuracoes'], { fragment: 'redes' });
  }

  protected ajustar(canal: ChaveDoCanal): void {
    this.ajustando.update((atual) => (atual === canal ? null : canal));
  }

  protected definirLegenda(canal: ChaveDoCanal, legenda: string): void {
    this.legendas.update((atuais) => ({ ...atuais, [canal]: legenda }));
  }

  protected marcar(canal: ChaveDoCanal, marcado: boolean): void {
    this.canaisMarcados.update((atuais) =>
      marcado ? [...atuais, canal] : atuais.filter((item) => item !== canal),
    );
  }

  protected nova(): void {
    this.rascunhoId.set(null);
    this.titulo.set('');
    this.texto.set('');
    this.legenda.set('');
    this.legendas.set({});
    this.imagem.set(null);
    this.erro.set(null);
    this.aviso.set(null);
  }

  protected trocarImagem(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (!arquivo) {
      return;
    }
    if (!TIPOS_DE_IMAGEM.includes(arquivo.type)) {
      this.erro.set('Envie uma imagem PNG ou JPEG.');
      return;
    }
    this.erro.set(null);
    this.store.enviarImagem(arquivo).subscribe({
      next: ({ chave }) => this.imagem.set({ chave, nome: arquivo.name }),
      error: (falha: unknown) =>
        this.erro.set(mensagemDaApi(falha, 'Não foi possível enviar a imagem.')),
    });
  }

  protected sugerir(): void {
    this.erro.set(null);
    this.store
      .sugerirLegenda({ modeloDeArte: this.modelo(), titulo: this.titulo(), texto: this.texto() })
      .subscribe({
        next: ({ legenda }) => this.legenda.set(legenda),
        error: (falha: unknown) =>
          this.erro.set(mensagemDaApi(falha, 'Não foi possível sugerir a legenda.')),
      });
  }

  protected pedirAgendamento(): void {
    if (this.validar()) {
      this.agendando.set(true);
    }
  }

  protected publicar(agendarPara?: string): void {
    this.agendando.set(false);
    if (!this.validar()) {
      return;
    }
    // Sem "editar", a API não deixa regravar o rascunho: cria outro.
    const rascunho = this.podeEditar ? this.rascunhoId() : null;
    this.store
      .publicar(this.dados(), rascunho, (id) => this.rascunhoId.set(id), agendarPara)
      .subscribe({
        next: (publicacao) => this.concluir(publicacao),
        error: (falha: unknown) =>
          this.erro.set(mensagemDaApi(falha, 'Não foi possível publicar.')),
      });
  }

  protected decidir(id: string, decisao: 'aprovar' | 'recusar'): void {
    this.store.decidir(id, decisao).subscribe({
      next: () =>
        this.toast.show({
          message: decisao === 'aprovar' ? 'Publicação aprovada.' : 'Voltou para rascunho.',
          tone: 'success',
        }),
      error: (falha: unknown) =>
        this.toast.show({
          message: mensagemDaApi(falha, 'Não foi possível concluir.'),
          tone: 'error',
        }),
    });
  }

  private concluir(publicacao: Publicacao): void {
    this.rascunhoId.set(null);
    if (publicacao.situacao === 'falhou') {
      this.erro.set(
        publicacao.entregas.find((entrega) => entrega.erro)?.erro ?? 'A publicação falhou.',
      );
      return;
    }
    const mensagens: Partial<Record<Publicacao['situacao'], string>> = {
      aguardando_aprovacao: 'Enviado para aprovação',
      agendada: 'Publicação agendada.',
    };
    const mensagem = mensagens[publicacao.situacao] ?? 'Publicado.';
    this.aviso.set(mensagem);
    this.toast.show({ message: mensagem, tone: 'success' });
    if (this.podeEditar) {
      this.store.carregarPendentes();
    }
  }

  private dados(): DadosDaPublicacao {
    const canais = this.linhasDosCanais()
      .filter((linha) => linha.marcado)
      .map((linha) => linha.canal);
    const legendas = Object.fromEntries(
      Object.entries(this.legendas()).filter(([, legenda]) => legenda?.trim()),
    );
    return {
      modeloDeArte: this.modelo(),
      titulo: this.titulo().trim(),
      texto: this.texto().trim(),
      legenda: this.legenda().trim(),
      legendas,
      canais,
      imagemChave: this.imagem()?.chave ?? null,
      usarIdentidade: this.usarIdentidade(),
    };
  }

  private validar(): boolean {
    this.aviso.set(null);
    let erro: string | null = null;
    if (!this.titulo().trim()) {
      erro = 'Informe o título da arte.';
    } else if (!this.linhasDosCanais().some((linha) => linha.marcado)) {
      erro = 'Escolha ao menos um canal conectado.';
    }
    this.erro.set(erro);
    return erro === null;
  }
}

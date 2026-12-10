import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import {
  EmptyState,
  ErrorState,
  Modal,
  NoPermissionState,
  PageHeader,
  Skeleton,
  ToastService,
  TutorialOverlay,
} from '@gymos/ui';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { CartaoDeBloco } from '../components/cartao-de-bloco';
import { ESTILOS_DO_BOTAO, ESTILOS_DO_CARTAO } from '../components/estilos-do-relatorio';
import { FiltrosDoRelatorio } from '../components/filtros-do-relatorio';
import { GavetaDoRelatorio } from '../components/gaveta-do-relatorio';
import { GradeDoRelatorio } from '../components/grade-do-relatorio';
import { RelatoriosProntos } from '../components/relatorios-prontos';
import { RelatoriosStore } from '../data-access/relatorios.store';
import type {
  ChaveDeBloco,
  Exportacao,
  FormatoDeExportacao,
  RelatorioSalvo,
} from '../models/relatorios';
import { lerOrigem, TUTORIAL_RELATORIOS } from '../utils/relatorios';

/** As três linhas de gráficos da tela; bloco que não veio nas opções some da linha. */
const LINHAS: readonly (readonly ChaveDeBloco[])[] = [
  ['receita-liquida', 'frequencia-por-dia', 'alunos-por-plano'],
  ['adesoes-e-cancelamentos', 'taxa-de-renovacao', 'inadimplencia'],
  ['ocupacao-das-aulas', 'mapa-de-calor', 'receita-por-origem'],
];

const CLASSE_DA_GAVETA_IMPRESSA = 'imprimindo-gaveta';

/** Relatórios (`Relatorios.html`): filtros, nove gráficos, relatórios prontos e a tabela do tipo. */
@Component({
  selector: 'app-relatorios-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [RelatoriosStore],
  imports: [
    PageHeader,
    Permission,
    FiltrosDoRelatorio,
    CartaoDeBloco,
    RelatoriosProntos,
    GradeDoRelatorio,
    GavetaDoRelatorio,
    Modal,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
  ],
  styles: `
    ${ESTILOS_DO_CARTAO}
    ${ESTILOS_DO_BOTAO}
    :host {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    /* Fechadas, as janelas não podem ocupar um lugar no espaçamento da página. */
    app-gaveta-do-relatorio,
    ui-modal,
    ui-tutorial-overlay {
      display: contents;
    }
    .cabecalho-acoes {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .corpo {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 20px;
    }
    app-filtros-do-relatorio {
      flex: 0 0 250px;
    }
    .conteudo {
      display: flex;
      flex: 1 1 520px;
      flex-direction: column;
      gap: 20px;
      min-width: 0;
    }
    .linha {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      align-items: stretch;
    }
    .reserva {
      flex: 1 1 260px;
      min-height: 182px;
    }
    .reserva--larga {
      min-height: 320px;
    }
    .tabela {
      overflow: hidden;
      padding: 0;
    }
    .tabela__topo {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 18px 20px 8px;
    }
    .tabela__acoes {
      display: flex;
      gap: 8px;
    }
    .tabela__estado {
      padding: 0 20px 20px;
    }
    .nome {
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .nome input {
      height: 42px;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      color: var(--ink);
      background: var(--surface);
      font: var(--font-weight-regular) 14px var(--font);
    }
    .falha {
      margin: 8px 0 0;
      font-size: 13px;
      color: var(--badge-late-fg);
    }
    @media (max-width: 760px) {
      app-filtros-do-relatorio {
        flex: 1 1 100%;
      }
    }
  `,
  template: `
    <div data-tutorial="cabecalho">
      <ui-page-header
        heading="Relatórios"
        subtitle="Escolha o tipo, aplique filtros e imprima ou exporte."
        (helpClick)="tutorialAberto.set(true)"
      >
        <div actions class="cabecalho-acoes nao-imprimir">
          <button
            *appPermission="'relatorios:criar'"
            type="button"
            class="botao botao--alto"
            [disabled]="store.estado() !== 'pronto'"
            (click)="abrirSalvar()"
          >
            Salvar relatório
          </button>
          <button
            type="button"
            class="botao botao--alto botao--tinta"
            [disabled]="store.estado() !== 'pronto'"
            (click)="imprimir()"
          >
            Imprimir
          </button>
        </div>
      </ui-page-header>
    </div>

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true"><ui-skeleton height="420px" /></div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar os Relatórios"
          description="Confira a conexão e tente de novo."
          (retry)="carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        @if (store.opcoes(); as opcoes) {
          <div class="corpo">
            @if (store.rascunho(); as filtros) {
              <app-filtros-do-relatorio
                class="nao-imprimir"
                data-tutorial="filtros"
                [opcoes]="opcoes"
                [filtros]="filtros"
                [salvos]="store.salvos()"
                [podeExcluir]="podeCriar"
                (alterar)="store.alterar($event)"
                (aplicar)="store.aplicar()"
                (limpar)="store.limpar()"
                (abrirSalvo)="store.abrirSalvo($event)"
                (excluirSalvo)="excluirSalvo($event)"
              />
            }
            <div class="conteudo">
              @if (linhas().length === 0 && opcoes.prontos.length === 0) {
                <ui-empty-state
                  heading="Nenhum relatório para o seu acesso"
                  description="Peça ao Administrador acesso aos dados que quer ver."
                />
              }
              @for (linha of linhas(); track linha.id; let primeira = $first) {
                <div class="linha" [attr.data-tutorial]="primeira ? 'principal' : null">
                  @if (primeira) {
                    @for (bloco of linha.blocos; track bloco.chave) {
                      <app-cartao-de-bloco
                        [titulo]="bloco.titulo"
                        [estado]="store.blocos()[bloco.chave]"
                        (visivel)="store.pedirBloco(bloco.chave)"
                        (tentar)="store.carregarBloco(bloco.chave)"
                      />
                    }
                  } @else {
                    @for (bloco of linha.blocos; track bloco.chave) {
                      @defer (on viewport; when mostrarTudo()) {
                        <app-cartao-de-bloco
                          [titulo]="bloco.titulo"
                          [estado]="store.blocos()[bloco.chave]"
                          (visivel)="store.pedirBloco(bloco.chave)"
                          (tentar)="store.carregarBloco(bloco.chave)"
                        />
                      } @placeholder {
                        <div class="reserva" aria-hidden="true"></div>
                      }
                    }
                  }
                </div>
              }

              @if (opcoes.prontos.length > 0) {
                @defer (on viewport; when mostrarTudo()) {
                  <app-relatorios-prontos
                    class="nao-imprimir"
                    data-tutorial="prontos"
                    [grupos]="opcoes.prontos"
                    (abrir)="store.abrirGaveta($event)"
                  />
                } @placeholder {
                  <div class="reserva reserva--larga" aria-hidden="true"></div>
                }
              }

              @defer (on viewport; when mostrarTudo()) {
                @let principal = store.principal();
                <section class="cartao tabela" data-tutorial="tabela">
                  <div class="tabela__topo">
                    <div>
                      <h2>
                        {{ principal.estado === 'pronto' ? principal.dados.titulo : 'Relatório' }}
                      </h2>
                      @if (principal.estado === 'pronto') {
                        <p class="cartao__sub">{{ principal.dados.subtitulo }}</p>
                      }
                    </div>
                    <div class="tabela__acoes nao-imprimir">
                      <button type="button" class="botao" (click)="imprimir()">Imprimir</button>
                      <button
                        type="button"
                        class="botao"
                        [disabled]="store.exportando() !== null"
                        (click)="exportar('pdf')"
                      >
                        {{ store.exportando() === 'pdf' ? 'Gerando…' : 'PDF' }}
                      </button>
                      <button
                        type="button"
                        class="botao"
                        [disabled]="store.exportando() !== null"
                        (click)="exportar('xlsx')"
                      >
                        {{ store.exportando() === 'xlsx' ? 'Gerando…' : 'Excel' }}
                      </button>
                    </div>
                  </div>
                  @switch (principal.estado) {
                    @case ('carregando') {
                      <div class="tabela__estado" aria-busy="true">
                        <ui-skeleton height="240px" />
                      </div>
                    }
                    @case ('erro') {
                      <div class="tabela__estado">
                        <ui-error-state
                          heading="Não foi possível carregar a tabela"
                          (retry)="store.carregarPrincipal()"
                        />
                      </div>
                    }
                    @default {
                      @if (principal.estado === 'pronto') {
                        <app-grade-do-relatorio
                          [tabela]="principal.dados"
                          (detalhar)="store.abrirGaveta('lancamentos', $event)"
                        />
                      }
                    }
                  }
                </section>
              } @placeholder {
                <div class="reserva reserva--larga" aria-hidden="true"></div>
              }
            </div>
          </div>
        }
      }
    }

    <app-gaveta-do-relatorio
      [gaveta]="store.gaveta()"
      [titulo]="tituloDaGaveta()"
      [exportando]="store.exportando()"
      (fechar)="store.fecharGaveta()"
      (tentar)="store.carregarGaveta()"
      (imprimir)="imprimirGaveta()"
      (exportar)="exportarGaveta($event)"
    />

    <ui-modal heading="Salvar relatório" [open]="salvando()" (openChange)="salvando.set($event)">
      <label class="nome">
        Nome do relatório
        <input
          type="text"
          maxlength="60"
          autocomplete="off"
          enterkeyhint="done"
          [value]="nome()"
          (input)="digitarNome($event)"
          (keydown.enter)="salvar()"
        />
      </label>
      @if (falhaAoSalvar(); as falha) {
        <p class="falha" role="alert">{{ falha }}</p>
      }
      <ng-container footer>
        <button type="button" class="botao" (click)="salvando.set(false)">Cancelar</button>
        <button
          type="button"
          class="botao botao--acento"
          [disabled]="!nome().trim() || gravando()"
          (click)="salvar()"
        >
          Salvar
        </button>
      </ng-container>
    </ui-modal>

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class RelatoriosPage {
  protected readonly store = inject(RelatoriosStore);
  private readonly rota = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly documento = inject(DOCUMENT);

  protected readonly podeCriar = inject(PERMISSION_CHECKER).pode('relatorios:criar');
  protected readonly tutorial = TUTORIAL_RELATORIOS;
  protected readonly tutorialAberto = signal(false);
  /** Força os blocos adiados a carregar (impressão). */
  protected readonly mostrarTudo = signal(false);
  private readonly aImprimir = signal(false);

  protected readonly salvando = signal(false);
  protected readonly gravando = signal(false);
  protected readonly nome = signal('');
  protected readonly falhaAoSalvar = signal<string | null>(null);

  protected readonly linhas = computed(() => {
    const disponiveis = new Map(
      (this.store.opcoes()?.blocos ?? []).map((bloco) => [bloco.chave, bloco]),
    );
    return LINHAS.map((chaves) => ({
      id: chaves[0] as string,
      blocos: chaves.flatMap((chave) => {
        const bloco = disponiveis.get(chave);
        return bloco ? [bloco] : [];
      }),
    })).filter((linha) => linha.blocos.length > 0);
  });

  protected readonly tituloDaGaveta = computed(() => {
    const gaveta = this.store.gaveta();
    if (!gaveta) {
      return '';
    }
    if (gaveta.tabela.estado === 'pronto') {
      return gaveta.tabela.dados.titulo;
    }
    const pronto = (this.store.opcoes()?.prontos ?? [])
      .flatMap((grupo) => grupo.itens)
      .find((item) => item.chave === gaveta.chave);
    return pronto?.titulo ?? 'Relatório';
  });

  constructor() {
    this.carregar();
    effect(() => {
      // Só imprime depois que tudo o que estava adiado respondeu.
      if (this.aImprimir() && this.store.tudoCarregado()) {
        untracked(() => {
          this.aImprimir.set(false);
          this.documento.defaultView?.setTimeout(() => this.documento.defaultView?.print(), 100);
        });
      }
    });
    inject(DestroyRef).onDestroy(() =>
      this.documento.body.classList.remove(CLASSE_DA_GAVETA_IMPRESSA),
    );
  }

  protected carregar(): void {
    const parametros = this.rota.snapshot.queryParamMap;
    this.store.carregar(lerOrigem((nome) => parametros.get(nome)));
  }

  protected imprimir(): void {
    this.documento.body.classList.remove(CLASSE_DA_GAVETA_IMPRESSA);
    this.mostrarTudo.set(true);
    this.aImprimir.set(true);
  }

  protected imprimirGaveta(): void {
    const janela = this.documento.defaultView;
    this.documento.body.classList.add(CLASSE_DA_GAVETA_IMPRESSA);
    janela?.addEventListener(
      'afterprint',
      () => this.documento.body.classList.remove(CLASSE_DA_GAVETA_IMPRESSA),
      { once: true },
    );
    janela?.print();
  }

  protected exportar(formato: FormatoDeExportacao): void {
    this.store.exportar(formato, (exportacao) => this.baixar(exportacao));
  }

  protected exportarGaveta(formato: FormatoDeExportacao): void {
    const gaveta = this.store.gaveta();
    if (gaveta) {
      this.store.exportar(formato, (exportacao) => this.baixar(exportacao), gaveta);
    }
  }

  private baixar(exportacao: Exportacao | null): void {
    if (exportacao?.situacao !== 'pronta' || !exportacao.url) {
      this.toast.show({
        message: 'Não foi possível gerar o arquivo agora. Tente de novo em instantes.',
        tone: 'error',
      });
      return;
    }
    const link = this.documento.createElement('a');
    link.href = exportacao.url;
    link.download = exportacao.nomeDoArquivo;
    link.rel = 'noopener';
    this.documento.body.append(link);
    link.click();
    link.remove();
    this.toast.show({ message: 'Arquivo gerado.', tone: 'success' });
  }

  protected abrirSalvar(): void {
    this.nome.set('');
    this.falhaAoSalvar.set(null);
    this.salvando.set(true);
  }

  protected digitarNome(evento: Event): void {
    this.nome.set((evento.target as HTMLInputElement).value);
  }

  protected salvar(): void {
    const nome = this.nome().trim();
    if (!nome || this.gravando()) {
      return;
    }
    this.gravando.set(true);
    this.store.salvar(nome).subscribe({
      next: (salvo) => {
        this.gravando.set(false);
        this.salvando.set(false);
        this.store.incluirSalvo(salvo);
        this.toast.show({ message: 'Relatório salvo.', tone: 'success' });
      },
      error: (erro: unknown) => {
        this.gravando.set(false);
        this.falhaAoSalvar.set(mensagemDaApi(erro));
      },
    });
  }

  protected excluirSalvo(salvo: RelatorioSalvo): void {
    this.store.excluirSalvo(salvo.id).subscribe({
      next: () => {
        this.store.retirarSalvo(salvo.id);
        this.toast.show({ message: 'Relatório salvo excluído.', tone: 'success' });
      },
      error: (erro: unknown) => this.toast.show({ message: mensagemDaApi(erro), tone: 'error' }),
    });
  }
}

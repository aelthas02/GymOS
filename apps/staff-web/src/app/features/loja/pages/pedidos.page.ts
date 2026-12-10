import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Kpi,
  NoPermissionState,
  PageHeader,
  Skeleton,
  Table,
  TableCell,
  type TableColumn,
  ToastService,
  TutorialOverlay,
} from '@gymos/ui';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { AbasDaLoja } from '../components/abas-da-loja';
import { GavetaDoPedido } from '../components/gaveta-do-pedido';
import { PedidosStore } from '../data-access/loja.store';
import type { FormaDoBalcao, PedidoDoPainel } from '../models/loja';
import {
  listaEmTexto,
  NOME_DA_ENTREGA,
  NOTA_DO_PEDIDO,
  reais,
  reaisInteiros,
  SITUACAO_DO_PEDIDO,
} from '../utils/apresentacao';
import { ESTILOS_DA_LOJA } from '../utils/estilos';
import { TUTORIAL_PEDIDOS } from '../utils/tutorial';

// Como em LojaPedidos.html: fr puro, cada linha se acomoda ao próprio conteúdo.
const COLUNAS: readonly TableColumn[] = [
  { key: 'numero', label: 'Pedido', width: '70px' },
  { key: 'aluno', label: 'Aluno', width: '1.1fr' },
  { key: 'itens', label: 'Itens', width: '1.6fr' },
  { key: 'total', label: 'Total', width: '90px', align: 'end' },
  { key: 'entrega', label: 'Entrega', width: '1.1fr' },
  { key: 'situacao', label: 'Situação', width: '1.2fr' },
  { key: 'nota', label: 'Nota fiscal', width: '1.2fr' },
  { key: 'acoes', label: '', width: '80px' },
];

/** Pedidos e estoque (`/loja/pedidos`, `LojaPedidos.html`). */
@Component({
  selector: 'app-pedidos-da-loja-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PedidosStore],
  imports: [
    PageHeader,
    Button,
    Badge,
    Kpi,
    Table,
    TableCell,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDaLoja,
    GavetaDoPedido,
  ],
  styles: [
    ESTILOS_DA_LOJA,
    `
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
      :host ::ng-deep .indicadores .bom .ui-kpi__value {
        color: var(--badge-ok-fg);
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
      .pedidos {
        flex: 2 1 600px;
        min-width: 0;
      }
      :host ::ng-deep .pedidos .ui-table__cell {
        min-width: auto;
      }
      .estoque {
        flex: 1 1 360px;
      }
      .estoque .subtitulo {
        margin-bottom: 12px;
      }
      .nivel {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: 9px;
        font-size: 13px;
      }
      .nivel__nome {
        flex: none;
        width: 110px;
      }
      .nivel__trilho {
        flex: 1;
        height: 10px;
        border-radius: 5px;
        background: var(--divider);
      }
      .nivel__barra {
        height: 10px;
        border-radius: 5px;
        background: var(--accent);
      }
      .nivel b {
        width: 78px;
        text-align: right;
      }
      .mais {
        padding: 12px 16px;
        border-top: 1px solid var(--divider);
      }
    `,
  ],
  template: `
    <ui-page-header
      heading="Loja"
      subtitle="Acompanhe pedidos do app e o que está acabando."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button
        actions
        variant="outline"
        size="lg"
        [loading]="store.exportando()"
        (click)="exportar()"
      >
        Exportar vendas
      </ui-button>
    </ui-page-header>

    <app-abas-da-loja />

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
          heading="Não foi possível carregar os pedidos"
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
            <ui-kpi
              class="bom"
              label="Vendas no mês"
              [value]="kpis.vendas"
              legend="Setor Loja no Financeiro"
            />
            <ui-kpi label="Pedidos" [value]="kpis.pedidos" [legend]="kpis.aguardando" />
            <ui-kpi label="Ticket médio" [value]="kpis.ticket" legend="Por pedido" />
            <ui-kpi
              [class.ruim]="kpis.haEstoqueBaixo"
              label="Estoque baixo"
              [value]="kpis.baixos"
              [legend]="kpis.nomesBaixos"
            />
          </div>

          <div class="colunas">
            <div class="pedidos" data-tutorial="pedidos">
              <section class="lista" aria-labelledby="titulo-dos-pedidos">
                <div class="lista__topo">
                  <div>
                    <h2 class="titulo" id="titulo-dos-pedidos">Pedidos recentes</h2>
                    <p class="subtitulo">Pagamento por PIX ou cartão pelo app</p>
                  </div>
                </div>
                @if (linhas().length === 0) {
                  <ui-empty-state
                    heading="Nenhum pedido ainda"
                    description="Os pedidos feitos no app aparecem aqui."
                    [icon]="true"
                  />
                } @else {
                  <ui-table
                    label="Pedidos recentes"
                    minWidth="980px"
                    [columns]="colunas"
                    [rows]="linhas()"
                  >
                    <ng-template uiTableCell="numero" let-linha>
                      <b>{{ linha.numero }}</b>
                    </ng-template>
                    <ng-template uiTableCell="situacao" let-linha>
                      <ui-badge [variant]="linha.tom">{{ linha.situacao }}</ui-badge>
                    </ng-template>
                    <ng-template uiTableCell="nota" let-linha>
                      <ui-badge [variant]="linha.tomDaNota">{{ linha.nota }}</ui-badge>
                    </ng-template>
                    <ng-template uiTableCell="acoes" let-linha>
                      <ui-button variant="outline" size="sm" (click)="abrir(linha.pedido)">
                        Abrir
                      </ui-button>
                    </ng-template>
                  </ui-table>
                  @if (store.proximoCursor()) {
                    <div class="mais">
                      <ui-button variant="outline" (click)="store.carregarMais()">
                        Ver mais
                      </ui-button>
                    </div>
                  }
                }
              </section>
            </div>

            <section
              class="cartao estoque"
              data-tutorial="estoque"
              aria-labelledby="titulo-estoque"
            >
              <h2 class="titulo" id="titulo-estoque">Estoque dos produtos</h2>
              <p class="subtitulo">Estoque mínimo de cada produto: ver Produtos</p>
              @for (nivel of niveis(); track nivel.produtoId) {
                <div class="nivel">
                  <span class="nivel__nome">{{ nivel.nome }}</span>
                  <div class="nivel__trilho" aria-hidden="true">
                    <div class="nivel__barra" [style.width.%]="nivel.percentual"></div>
                  </div>
                  <b>{{ nivel.estoque }} un.</b>
                </div>
              }
            </section>
          </div>
        }
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />

    <app-gaveta-do-pedido
      [pedido]="aberto()"
      [processando]="store.processando()"
      [erro]="erroDaGaveta()"
      (fechar)="aberto.set(null)"
      (entregarPedido)="entregar($event)"
      (cancelarPedido)="cancelar()"
    />
  `,
})
export class PedidosPage {
  protected readonly store = inject(PedidosStore);
  private readonly toast = inject(ToastService);

  protected readonly colunas = COLUNAS;
  protected readonly linhasDeEspera = [1, 2, 3];
  protected readonly tutorial = TUTORIAL_PEDIDOS;
  protected readonly tutorialAberto = signal(false);
  protected readonly aberto = signal<PedidoDoPainel | null>(null);
  protected readonly erroDaGaveta = signal<string | null>(null);

  protected readonly indicadores = computed(() => {
    const kpis = this.store.resumo()?.kpis;
    return kpis
      ? {
          vendas: reaisInteiros(kpis.vendasNoMesCentavos),
          pedidos: String(kpis.pedidosNoMes),
          aguardando: `${kpis.aguardandoRetirada} aguardando retirada`,
          ticket: reaisInteiros(kpis.ticketMedioCentavos),
          baixos: String(kpis.estoqueBaixo.quantidade),
          haEstoqueBaixo: kpis.estoqueBaixo.quantidade > 0,
          nomesBaixos: listaEmTexto(kpis.estoqueBaixo.produtos) || 'Tudo acima do mínimo',
        }
      : null;
  });
  protected readonly niveis = computed(() => this.store.resumo()?.estoque ?? []);
  protected readonly linhas = computed(() =>
    this.store.pedidos().map((pedido) => ({
      id: pedido.id,
      pedido,
      numero: `#${pedido.numero}`,
      aluno: pedido.alunoNome,
      itens: pedido.resumo,
      total: reais(pedido.totalCentavos),
      entrega: NOME_DA_ENTREGA[pedido.entrega],
      situacao: SITUACAO_DO_PEDIDO[pedido.situacao].texto,
      tom: SITUACAO_DO_PEDIDO[pedido.situacao].tom,
      nota: NOTA_DO_PEDIDO[pedido.nota].texto,
      tomDaNota: NOTA_DO_PEDIDO[pedido.nota].tom,
    })),
  );

  constructor() {
    this.store.carregar();
  }

  protected abrir(pedido: PedidoDoPainel): void {
    this.erroDaGaveta.set(null);
    this.aberto.set(pedido);
  }

  protected entregar(forma: FormaDoBalcao | undefined): void {
    const pedido = this.aberto();
    if (!pedido) {
      return;
    }
    this.erroDaGaveta.set(null);
    this.store.entregar(pedido.id, forma).subscribe({
      next: (entregue) => {
        this.aberto.set(entregue);
        this.toast.show({ message: 'Pedido entregue.', tone: 'success' });
      },
      error: (falha: unknown) =>
        this.erroDaGaveta.set(mensagemDaApi(falha, 'Não foi possível entregar o pedido.')),
    });
  }

  protected cancelar(): void {
    const pedido = this.aberto();
    if (!pedido) {
      return;
    }
    this.erroDaGaveta.set(null);
    this.store.cancelar(pedido.id).subscribe({
      next: (cancelado) => {
        this.aberto.set(cancelado);
        this.toast.show({ message: 'Pedido cancelado.', tone: 'success' });
      },
      error: (falha: unknown) =>
        this.erroDaGaveta.set(mensagemDaApi(falha, 'Não foi possível cancelar o pedido.')),
    });
  }

  protected exportar(): void {
    this.store.exportar().subscribe({
      next: (csv) => {
        const url = URL.createObjectURL(csv);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'vendas-da-loja.csv';
        link.click();
        URL.revokeObjectURL(url);
      },
      error: () =>
        this.toast.show({ message: 'Não foi possível exportar as vendas.', tone: 'error' }),
    });
  }
}

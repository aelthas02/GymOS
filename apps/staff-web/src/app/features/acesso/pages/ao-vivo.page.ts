import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import {
  Avatar,
  Badge,
  BarChart,
  EmptyState,
  ErrorState,
  Modal,
  NoPermissionState,
  Skeleton,
  Table,
  TableCell,
  type TableColumn,
  TutorialOverlay,
} from '@gymos/ui';
import { AbasDeAcesso } from '../components/abas-de-acesso';
import { CabecalhoDeAcesso } from '../components/cabecalho-de-acesso';
import { ESTILOS_DA_PAGINA, ESTILOS_DO_CARTAO } from '../components/estilos';
import { FormularioDeCapacidade } from '../components/formulario-de-capacidade';
import { type Indicador, Indicadores } from '../components/indicadores';
import { AoVivoStore } from '../data-access/ao-vivo.store';
import {
  horaDe,
  nomeDoMetodo,
  resultadoDoAcesso,
  textoDoAtraso,
  textoDosNegados,
} from '../utils/apresentacao';
import { TUTORIAL_AO_VIVO } from '../utils/tutorial';

/** Colunas de `AcessoAoVivo.html`. */
const COLUNAS: readonly TableColumn[] = [
  { key: 'hora', label: 'Hora', width: '70px' },
  { key: 'aluno', label: 'Aluno', width: '1.4fr' },
  { key: 'metodo', label: 'Método', width: '100px' },
  { key: 'resultado', label: 'Resultado', width: '1.6fr' },
];

const ALERTAS_DE_ATRASO = 3;

interface Alerta {
  id: string;
  tom: 'late' | 'soon' | 'off';
  texto: string;
}

/** Aba "Acessos ao vivo" (`/acesso/ao-vivo`, `AcessoAoVivo.html`). */
@Component({
  selector: 'app-ao-vivo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AoVivoStore],
  imports: [
    AbasDeAcesso,
    CabecalhoDeAcesso,
    Indicadores,
    Avatar,
    Badge,
    BarChart,
    Table,
    TableCell,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    Modal,
    FormularioDeCapacidade,
  ],
  styles: [
    ESTILOS_DA_PAGINA,
    ESTILOS_DO_CARTAO,
    `
      .acessos {
        flex: 1.7 1 520px;
      }
      .alertas {
        flex: 1 1 300px;
        align-self: flex-start;
      }
      .alertas h2 {
        margin-bottom: 12px;
      }
      ul {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        padding: 10px 12px;
        border-radius: var(--radius-control);
        font-size: 13px;
        line-height: 1.5;
      }
      .alerta--late {
        background: var(--badge-late-bg);
      }
      .alerta--soon {
        background: var(--badge-soon-bg);
      }
      .alerta--off {
        background: var(--badge-off-bg);
      }
      .sem-alertas {
        margin: 0;
        color: var(--muted);
        font-size: 13px;
      }
      .grafico {
        margin-top: 12px;
      }
    `,
  ],
  template: `
    <app-cabecalho-de-acesso
      subtitulo="Quem entra e sai da academia, em tempo real."
      (ajuda)="tutorialAberto.set(true)"
    />
    <app-abas-de-acesso ativa="ao-vivo" />

    @switch (store.estado()) {
      @case ('carregando') {
        <div class="espera" aria-busy="true">
          @for (linha of linhasDeEspera; track linha) {
            <ui-skeleton height="56px" />
          }
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar os acessos"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <app-indicadores
          data-tutorial="indicadores"
          [itens]="indicadores()"
          (acionar)="editandoCapacidade.set(true)"
        />

        <div class="linha">
          <section class="cartao cartao--tabela acessos" data-tutorial="lista">
            <div class="cartao__topo">
              <h2>Acessos de agora</h2>
              <p class="cartao__subtitulo" aria-live="polite">
                {{
                  store.semConexao()
                    ? 'Sem conexão em tempo real. Tentando reconectar…'
                    : 'Atualiza sozinho a cada acesso'
                }}
              </p>
            </div>
            @if (linhas().length === 0) {
              <ui-empty-state
                heading="Nenhum acesso hoje"
                description="Os próximos aparecem aqui sozinhos."
              />
            } @else {
              <ui-table
                label="Acessos de agora"
                minWidth="560px"
                [rowHeight]="59"
                [columns]="colunas"
                [rows]="linhas()"
              >
                <ng-template uiTableCell="aluno" let-linha>
                  <div class="aluno">
                    <ui-avatar [name]="linha.aluno" [size]="34" [decorative]="true" />
                    <b>{{ linha.aluno }}</b>
                  </div>
                </ng-template>
                <ng-template uiTableCell="resultado" let-linha>
                  <ui-badge [variant]="linha.tom">{{ linha.resultado }}</ui-badge>
                </ng-template>
              </ui-table>
            }
          </section>

          <section class="cartao alertas" data-tutorial="alertas">
            <h2>Alertas</h2>
            @if (alertas().length === 0) {
              <p class="sem-alertas">Nenhum alerta agora.</p>
            } @else {
              <ul>
                @for (alerta of alertas(); track alerta.id) {
                  <li [class]="'alerta--' + alerta.tom">{{ alerta.texto }}</li>
                }
              </ul>
            }
          </section>
        </div>

        <section class="cartao" data-tutorial="ocupacao">
          <h2>Ocupação ao longo do dia</h2>
          <p class="cartao__subtitulo">Média de entradas por horário nos últimos 30 dias</p>
          <ui-bar-chart
            class="grafico"
            resumo="Média de entradas por horário"
            colunaRotulo="Horário"
            colunaValor="Entradas"
            mensagemVazia="Sem entradas nos últimos 30 dias"
            [dados]="ocupacao().dados"
            [destaque]="ocupacao().agora"
            [largura]="924"
            [altura]="122"
            [colunasCheias]="colunasCheias"
          />
        </section>
      }
    }

    <ui-modal heading="Capacidade da academia" [(open)]="editandoCapacidade">
      @if (editandoCapacidade()) {
        <app-formulario-de-capacidade
          [atual]="store.ocupacao()?.capacidade ?? null"
          (concluido)="editandoCapacidade.set(false)"
        />
      }
    </ui-modal>

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class AoVivoPage {
  protected readonly store = inject(AoVivoStore);

  private readonly podeInformarCapacidade = inject(PERMISSION_CHECKER).pode(
    'configuracoes.catraca:editar',
  );

  protected readonly tutorial = TUTORIAL_AO_VIVO;
  protected readonly editandoCapacidade = signal(false);
  protected readonly tutorialAberto = signal(false);
  protected readonly colunas = COLUNAS;
  protected readonly colunasCheias = { espaco: 14 };
  protected readonly linhasDeEspera = [1, 2, 3, 4, 5];

  protected readonly linhas = computed(() =>
    this.store.acessos().map((acesso) => {
      const { texto, tom } = resultadoDoAcesso(acesso);
      return {
        id: acesso.acessoId,
        hora: horaDe(acesso.registradoEm),
        aluno: acesso.nome ?? 'Não identificado',
        metodo: nomeDoMetodo(acesso.metodo),
        resultado: texto,
        tom,
      };
    }),
  );

  protected readonly indicadores = computed<Indicador[]>(() => {
    const contagem = this.store.contagem();
    const frequencia = this.store.porHorario();
    const ocupacao = this.store.ocupacao();
    const pico = frequencia?.horarioMaisCheio ?? null;
    const media = frequencia?.faixas.find((faixa) => faixa.hora === pico)?.mediaPorDia;
    return [
      {
        rotulo: 'Check-ins hoje',
        valor: String(contagem?.liberados ?? '—'),
        legenda: `Até ${horaDe(this.store.agora())}`,
      },
      {
        rotulo: 'Na academia agora',
        valor: String(ocupacao?.presentes ?? '—'),
        legenda: ocupacao?.capacidade
          ? `Capacidade ${ocupacao.capacidade}`
          : 'Capacidade não informada',
        tom: 'ok',
        acao: this.podeInformarCapacidade ? 'alterar a capacidade' : undefined,
      },
      {
        rotulo: 'Acessos negados',
        valor: String(contagem?.negados ?? '—'),
        legenda: 'Mensalidade ou plano',
        tom: 'alerta',
      },
      {
        rotulo: 'Pico previsto',
        valor: pico === null ? '—' : `${pico}h`,
        legenda:
          media === undefined
            ? 'Sem entradas nos últimos 30 dias'
            : `Média ${Math.round(media)} pessoas`,
      },
    ];
  });

  protected readonly ocupacao = computed(() => {
    const faixas = (this.store.porHorario()?.faixas ?? []).filter((faixa) => faixa.entradas > 0);
    const horaAtual = Number(horaDe(this.store.agora()).slice(0, 2));
    return {
      dados: faixas.map((faixa) => ({
        rotulo: `${faixa.hora}h`,
        valor: Math.round(faixa.mediaPorDia),
      })),
      agora: faixas.findIndex((faixa) => faixa.hora === horaAtual),
    };
  });

  protected readonly alertas = computed<Alerta[]>(() => {
    const doDia = this.store.alertasDoDia();
    const atrasados: Alerta[] = (doDia?.atrasados ?? [])
      .slice(0, ALERTAS_DE_ATRASO)
      .map((tentativa) => ({
        id: tentativa.alunoId,
        tom: 'late',
        texto: textoDoAtraso(tentativa),
      }));
    const dispositivos: Alerta[] = this.store.alertasDeDispositivo().map((alerta) => ({
      id: alerta.id,
      tom: alerta.aberto ? 'late' : 'soon',
      texto: alerta.texto.endsWith('.') ? alerta.texto : `${alerta.texto}.`,
    }));
    const negados: Alerta[] =
      doDia && doDia.negados > 0
        ? [{ id: 'negados', tom: 'off', texto: textoDosNegados(doDia) }]
        : [];
    return [...atrasados, ...dispositivos, ...negados];
  });

  constructor() {
    this.store.carregar();
  }
}

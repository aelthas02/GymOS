import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Permission } from '@gymos/shared-forms';
import { formatarTempoRelativo } from '@gymos/shared-pipes/formatadores';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  NoPermissionState,
  Skeleton,
  Table,
  TableCell,
  type TableColumn,
  ToastService,
  TutorialOverlay,
} from '@gymos/ui';
import { AbasDeAcesso } from '../components/abas-de-acesso';
import { CabecalhoDeAcesso } from '../components/cabecalho-de-acesso';
import { CadastroBiometrico } from '../components/cadastro-biometrico';
import { ESTILOS_DA_PAGINA, ESTILOS_DO_CARTAO } from '../components/estilos';
import { RegrasDeAcesso } from '../components/regras-de-acesso';
import { CatracaStore } from '../data-access/catraca.store';
import type { RegrasDeAcesso as Regras, ResultadoDoTeste } from '../models/acesso';
import { mensagemDaApi, metodosDoDispositivo, statusDoDispositivo } from '../utils/apresentacao';
import { TUTORIAL_CATRACA } from '../utils/tutorial';

/** Colunas de `AcessoCatraca.html`. */
const COLUNAS: readonly TableColumn[] = [
  { key: 'nome', label: 'Dispositivo', width: '1fr' },
  { key: 'local', label: 'Local', width: '1.3fr' },
  { key: 'status', label: 'Status', width: '1.2fr' },
  { key: 'metodos', label: 'Métodos', width: '1.4fr' },
  { key: 'acoes', label: '', width: '100px' },
];

function mensagemDoTeste(nome: string, resultado: ResultadoDoTeste): string {
  switch (resultado.estado) {
    case 'ok':
      return resultado.latenciaEmMs === undefined
        ? `${nome} respondeu.`
        : `${nome} respondeu em ${resultado.latenciaEmMs} ms.`;
    case 'falhou':
      return `${nome} não respondeu${resultado.motivo ? `: ${resultado.motivo}` : ''}.`;
    default:
      return `O computador da catraca não respondeu a tempo ao teste de ${nome}.`;
  }
}

/** Aba "Catraca e dispositivos" (`/acesso/catraca`, `AcessoCatraca.html`). */
@Component({
  selector: 'app-catraca-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CatracaStore],
  imports: [
    AbasDeAcesso,
    CabecalhoDeAcesso,
    CadastroBiometrico,
    RegrasDeAcesso,
    Badge,
    Button,
    Table,
    TableCell,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    Permission,
    RouterLink,
  ],
  styles: [
    ESTILOS_DA_PAGINA,
    ESTILOS_DO_CARTAO,
    `
      .dispositivos {
        flex: 1.7 1 520px;
      }
      .regras,
      .biometria,
      .agente {
        flex: 1 1 320px;
        align-self: flex-start;
        min-width: 0;
      }
      .bloco {
        padding: 16px;
      }
      .agente h2 {
        margin-bottom: 12px;
      }
      .agente__texto {
        margin: 0;
        font-size: 14px;
        line-height: 1.6;
      }
      .agente__item + .agente__item {
        margin-top: 16px;
      }
      .agente__situacao {
        margin-top: 12px;
      }
      :host ::ng-deep .dispositivos ui-table ui-button button {
        min-height: 34px;
        padding: 0 12px;
      }
    `,
  ],
  template: `
    <app-cabecalho-de-acesso
      subtitulo="Dispositivos conectados, cadastro de face e regras."
      (ajuda)="tutorialAberto.set(true)"
    />
    <app-abas-de-acesso ativa="catraca" />

    <div class="linha">
      <section class="cartao cartao--tabela dispositivos" data-tutorial="dispositivos">
        <div class="cartao__topo">
          <h2>Dispositivos</h2>
          <p class="cartao__subtitulo">Funcionam mesmo sem internet e sincronizam depois</p>
        </div>
        @switch (store.dispositivos.estado()) {
          @case ('carregando') {
            <div class="bloco espera" aria-busy="true">
              <ui-skeleton height="44px" />
              <ui-skeleton height="44px" />
              <ui-skeleton height="44px" />
            </div>
          }
          @case ('erro') {
            <div class="bloco">
              <ui-error-state
                heading="Não foi possível carregar os dispositivos"
                (retry)="store.dispositivos.carregar()"
              />
            </div>
          }
          @case ('sem-permissao') {
            <ui-no-permission-state />
          }
          @default {
            @if (linhas().length === 0) {
              <ui-empty-state
                heading="Nenhum dispositivo cadastrado"
                description="Conecte o computador da catraca em Configurações."
                [icon]="true"
              >
                <ui-button *appPermission="'configuracoes:ver'" actions routerLink="/configuracoes">
                  Abrir Configurações
                </ui-button>
              </ui-empty-state>
            } @else {
              <ui-table
                label="Dispositivos"
                minWidth="680px"
                [rowHeight]="59"
                [columns]="colunas"
                [rows]="linhas()"
              >
                <ng-template uiTableCell="nome" let-linha>
                  <b>{{ linha.nome }}</b>
                </ng-template>
                <ng-template uiTableCell="status" let-linha>
                  <ui-badge [variant]="linha.status.tom">{{ linha.status.texto }}</ui-badge>
                </ng-template>
                <ng-template uiTableCell="acoes" let-linha>
                  <ui-button
                    *appPermission="'configuracoes.catraca:editar'"
                    size="sm"
                    variant="outline"
                    [loading]="linha.testando"
                    (click)="testar(linha.id, linha.nome)"
                  >
                    Testar <span class="ui-sr-only">{{ linha.nome }}</span>
                  </ui-button>
                </ng-template>
              </ui-table>
            }
          }
        }
      </section>

      <div class="regras" data-tutorial="regras">
        @switch (store.regras.estado()) {
          @case ('carregando') {
            <div class="cartao espera" aria-busy="true">
              <ui-skeleton height="200px" />
            </div>
          }
          @case ('erro') {
            <ui-error-state
              heading="Não foi possível carregar as regras"
              (retry)="store.regras.carregar()"
            />
          }
          @case ('sem-permissao') {
            <div class="cartao"><ui-no-permission-state /></div>
          }
          @default {
            @if (store.regras.dados(); as regras) {
              <app-regras-de-acesso
                [regras]="regras"
                [salvando]="store.salvandoRegras()"
                [falha]="falhaAoSalvar()"
                (salvar)="salvarRegras($event)"
              />
            }
          }
        }
      </div>
    </div>

    <div class="linha">
      <app-cadastro-biometrico
        *appPermission="'acesso:criar'"
        class="biometria"
        data-tutorial="biometria"
        [dispositivos]="store.dispositivos.dados() ?? []"
      />

      <section class="cartao agente" data-tutorial="agente">
        <h2>Agente local</h2>
        @switch (store.agentes.estado()) {
          @case ('carregando') {
            <div class="espera" aria-busy="true"><ui-skeleton height="72px" /></div>
          }
          @case ('erro') {
            <ui-error-state
              heading="Não foi possível carregar o agente local"
              (retry)="store.agentes.carregar()"
            />
          }
          @case ('sem-permissao') {
            <ui-no-permission-state />
          }
          @default {
            @for (agente of agentes(); track agente.id) {
              <div class="agente__item">
                <p class="agente__texto">{{ agente.texto }}</p>
                <div class="agente__situacao">
                  <ui-badge [variant]="agente.online ? 'ok' : 'late'">
                    {{ agente.online ? 'Sincronizado' : 'Sem conexão' }}
                  </ui-badge>
                </div>
              </div>
            } @empty {
              <ui-empty-state
                heading="Nenhum computador pareado"
                description="Gere o código de pareamento em Configurações."
              />
            }
          }
        }
      </section>
    </div>

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class CatracaPage {
  protected readonly store = inject(CatracaStore);
  private readonly toast = inject(ToastService);

  protected readonly tutorial = TUTORIAL_CATRACA;
  protected readonly tutorialAberto = signal(false);
  protected readonly colunas = COLUNAS;
  protected readonly falhaAoSalvar = signal('');

  protected readonly linhas = computed(() => {
    const testando = this.store.testando();
    const agora = this.store.agora();
    return (this.store.dispositivos.dados() ?? []).map((dispositivo) => ({
      id: dispositivo.id,
      nome: dispositivo.nome,
      local: dispositivo.local,
      status: statusDoDispositivo(dispositivo, agora),
      metodos: metodosDoDispositivo(dispositivo.metodos),
      testando: testando.has(dispositivo.id),
    }));
  });

  protected readonly agentes = computed(() => {
    const agora = this.store.agora();
    return (this.store.agentes.dados() ?? []).map((agente) => {
      const sincronizacao = agente.ultimaSincronizacaoEm
        ? `Última sincronização ${formatarTempoRelativo(agente.ultimaSincronizacaoEm, 'longa', agora)}.`
        : 'Ainda não sincronizou.';
      return {
        id: agente.id,
        online: agente.online,
        texto: `${agente.nome} ${agente.online ? 'conectado' : 'sem conexão'}. ${sincronizacao} Se a internet cair, a catraca segue liberando acessos e envia tudo depois.`,
      };
    });
  });

  constructor() {
    this.store.carregar();
  }

  protected testar(id: string, nome: string): void {
    this.store.testar(id).subscribe({
      next: (resultado) =>
        this.toast.show({
          message: mensagemDoTeste(nome, resultado),
          tone: resultado.estado === 'ok' ? 'success' : 'error',
        }),
      error: (falha: unknown) =>
        this.toast.show({
          message: mensagemDaApi(falha, `Não foi possível testar ${nome}.`),
          tone: 'error',
        }),
    });
  }

  protected salvarRegras(regras: Regras): void {
    this.falhaAoSalvar.set('');
    this.store.salvarRegras(regras).subscribe({
      next: () => this.toast.show({ message: 'Regras de acesso salvas.', tone: 'success' }),
      error: (falha: unknown) =>
        this.falhaAoSalvar.set(mensagemDaApi(falha, 'Não foi possível salvar as regras.')),
    });
  }
}

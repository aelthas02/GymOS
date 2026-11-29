import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { Button, ErrorState, Modal, NoPermissionState, Skeleton } from '@gymos/ui';
import { forkJoin, map, tap } from 'rxjs';
import { AuthStore } from '../../../core/sessao/auth.store';
import { TenantStore } from '../../../core/tenant/tenant.store';
import { baixarTexto } from '../../alunos/utils/apresentacao';
import { Recurso } from '../../configuracoes/data-access/recurso';
import { PaginaDoAssistente } from '../components/pagina-do-assistente';
import { AssistenteStore } from '../data-access/assistente.store';
import { agenteDaAcademia } from '../utils/catraca';
import { csvDasLinhas } from '../utils/importacao';
import { destinoDeRetomada, TOTAL_DE_PASSOS } from '../utils/passos';
import { type DadosDoResumo, resumoDosPassos } from '../utils/resumo';

/** "Tudo pronto" (`PassoFim.html`): o resumo por passo, com check ou alerta. */
@Component({
  selector: 'app-tudo-pronto-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AssistenteStore],
  imports: [PaginaDoAssistente, RouterLink, Button, Modal, Skeleton, ErrorState, NoPermissionState],
  styles: `
    section {
      box-sizing: border-box;
      width: 100%;
      max-width: 720px;
      margin: 0 auto;
      padding: 32px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    .fim__selo {
      display: flex;
      justify-content: center;
      align-items: center;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: var(--accent);
      color: var(--accent-contrast);
      font-size: 26px;
      font-weight: var(--font-weight-bold);
    }
    h1 {
      margin: 16px 0 6px;
      font-size: 28px;
      font-weight: var(--font-weight-bold);
    }
    .fim__texto {
      margin: 0 0 16px;
      color: var(--muted);
      font-size: 15px;
      line-height: 1.5;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      gap: 12px;
      align-items: center;
      padding: 12px 0;
      border-top: 1px solid var(--divider);
    }
    .fim__marca {
      display: flex;
      flex: none;
      justify-content: center;
      align-items: center;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--accent);
      color: var(--accent-contrast);
      font-size: 14px;
      font-weight: var(--font-weight-bold);
    }
    .fim__marca--alerta {
      background: var(--chart-3);
      color: var(--ink);
    }
    .fim__item {
      font-size: 14px;
      font-weight: var(--font-weight-semibold);
    }
    .fim__detalhe {
      color: var(--muted);
      font-size: 13px;
    }
    .fim__sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .fim__acoes {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 22px;
    }
    .fim__linhas li {
      font-size: 13px;
      padding: 8px 0;
    }
    :host ::ng-deep ui-button .ui-button--accent {
      border-width: 0;
    }
  `,
  template: `
    <app-pagina-do-assistente>
      <section aria-labelledby="titulo-do-fim">
        @switch (dados.estado()) {
          @case ('carregando') {
            <div aria-busy="true"><ui-skeleton height="360px" /></div>
          }
          @case ('erro') {
            <ui-error-state
              heading="Não foi possível carregar o resumo"
              description="Confira a conexão e tente de novo."
              (retry)="dados.carregar()"
            />
          }
          @case ('sem-permissao') {
            <ui-no-permission-state />
          }
          @default {
            <span class="fim__selo" aria-hidden="true">&#10003;</span>
            <h1 id="titulo-do-fim">Tudo pronto, {{ nome() }}</h1>
            <p class="fim__texto">
              A {{ academia() }} já pode usar o GymOS. Você pode mudar qualquer coisa depois.
            </p>
            <ul>
              @for (item of resumo(); track item.titulo) {
                <li>
                  <span
                    class="fim__marca"
                    [class.fim__marca--alerta]="!item.pronto"
                    aria-hidden="true"
                    >{{ item.pronto ? '&#10003;' : '!' }}</span
                  >
                  <div>
                    <div class="fim__item">
                      {{ item.titulo }}
                      <span class="fim__sr">{{ item.pronto ? ', pronto' : ', pendente' }}</span>
                    </div>
                    <div class="fim__detalhe">{{ item.detalhe }}</div>
                  </div>
                </li>
              }
            </ul>
            <div class="fim__acoes">
              <ui-button size="xl" variant="accent" routerLink="/inicio">
                Ir para o Início
              </ui-button>
              @if (linhas().length > 0) {
                <ui-button size="xl" variant="outline" (click)="vendoLinhas.set(true)">
                  Ver linhas para corrigir
                </ui-button>
              }
            </div>
          }
        }
      </section>
    </app-pagina-do-assistente>

    <ui-modal heading="Linhas para corrigir" [(open)]="vendoLinhas">
      <ul class="fim__linhas">
        @for (linha of linhas(); track linha.linha) {
          <li>
            <b>Linha {{ linha.linha }}</b
            ><span>{{ linha.motivo }}</span>
          </li>
        }
      </ul>
      <ui-button footer variant="outline" (click)="baixarLinhas()">Baixar lista (CSV)</ui-button>
    </ui-modal>
  `,
})
export class TudoProntoPage {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly assistente = inject(AssistenteStore);
  private readonly auth = inject(AuthStore);
  private readonly tenant = inject(TenantStore);
  private readonly router = inject(Router);

  protected readonly vendoLinhas = signal(false);

  protected readonly dados = new Recurso<DadosDoResumo>(() =>
    forkJoin({
      progresso: this.assistente.ler(),
      planos: this.api.get('/api/planos'),
      identidade: this.api.get('/api/public/tenant'),
      agentes: this.api.get('/api/agentes-da-catraca'),
    }).pipe(
      tap(({ progresso }) => {
        // Antes de concluir não há "Tudo pronto": volta para onde parou.
        if (!progresso.concluido && progresso.passoAtual <= TOTAL_DE_PASSOS) {
          void this.router.navigateByUrl(destinoDeRetomada(progresso.passoAtual));
        }
      }),
      map(({ progresso, planos, identidade, agentes }) => ({
        progresso,
        planos,
        temLogotipo: identidade.logotipoUrl !== null,
        catracaConectada: agenteDaAcademia(agentes.itens)?.online ?? false,
      })),
    ),
  );

  protected readonly nome = computed(() => this.auth.perfil()?.nome?.split(' ')[0] ?? '');
  protected readonly academia = computed(() => this.tenant.identidade()?.nome ?? 'academia');
  protected readonly resumo = computed(() => {
    const dados = this.dados.dados();
    return dados ? resumoDosPassos(dados) : [];
  });
  protected readonly linhas = computed(
    () => this.dados.dados()?.progresso.importacao?.linhas ?? [],
  );

  constructor() {
    this.dados.carregar();
  }

  protected baixarLinhas(): void {
    const importado = this.dados.dados()?.progresso.importacao;
    if (importado) {
      baixarTexto('linhas-para-corrigir.csv', csvDasLinhas(importado));
    }
  }
}

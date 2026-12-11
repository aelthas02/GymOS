import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  Button,
  type Crumb,
  EmptyState,
  ErrorState,
  Icon,
  NoPermissionState,
  PageHeader,
  Skeleton,
} from '@gymos/ui';
import { AbasDaFicha } from '../components/abas-da-ficha';
import { LinhaDoTempoStore } from '../data-access/linha-do-tempo.store';
import type { EventoDaLinhaDoTempo, TipoDeEvento } from '../models/aluno';

const TIPO: Readonly<Record<TipoDeEvento, { readonly rotulo: string; readonly icone: string }>> = {
  pagamento: { rotulo: 'Pagamentos', icone: 'cartao' },
  acesso: { rotulo: 'Acessos', icone: 'checkin' },
  treino: { rotulo: 'Treinos', icone: 'dumbbell' },
  avaliacao: { rotulo: 'Avaliações', icone: 'coracao' },
  aviso: { rotulo: 'Avisos', icone: 'bell' },
  mensagem: { rotulo: 'Mensagens', icone: 'chat' },
  contrato: { rotulo: 'Contrato', icone: 'list' },
};

const FUSO = 'America/Sao_Paulo';
const diaDe = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO });
const diaPorExtenso = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const hora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  hour: '2-digit',
  minute: '2-digit',
});

interface DiaDaLinha {
  readonly chave: string;
  readonly rotulo: string;
  readonly eventos: readonly EventoDaLinhaDoTempo[];
}

/**
 * Ficha do aluno › Linha do tempo: tudo o que aconteceu com o aluno (pagamentos, acessos, treinos,
 * avaliações, avisos, mensagens e contrato), do mais novo ao mais antigo, agrupado por dia, com
 * filtro por tipo e páginas de 20. A avaliação só aparece com `saude:avaliacoes:ver` (a API decide).
 */
@Component({
  selector: 'app-linha-do-tempo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [LinhaDoTempoStore],
  imports: [
    PageHeader,
    AbasDaFicha,
    Button,
    Icon,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
  ],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .linha__filtros {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .linha__chip {
      padding: 7px 14px;
      border: 1px solid var(--border);
      border-radius: var(--radius-pill);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 13px var(--font);
      cursor: pointer;
    }
    .linha__chip[aria-pressed='true'] {
      border-color: var(--ink);
      background: var(--ink);
      color: var(--on-ink);
    }
    .linha__chip:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .linha__cartao {
      box-sizing: border-box;
      padding: 8px 20px 16px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    .linha__total {
      margin: 12px 0 0;
      font-size: 13px;
      color: var(--muted);
    }
    .linha__dia {
      margin: 18px 0 4px;
      font-size: 12px;
      font-weight: var(--font-weight-semibold);
      letter-spacing: 0.8px;
      text-transform: uppercase;
      color: var(--muted);
    }
    .linha__lista {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .linha__evento {
      display: grid;
      grid-template-columns: 36px minmax(0, 1fr) auto;
      gap: 12px;
      align-items: start;
      padding: 10px 0;
      border-top: 1px solid var(--divider);
    }
    .linha__icone {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: var(--badge-off-bg);
      color: var(--ink);
    }
    .linha__icone--positivo {
      background: var(--badge-ok-bg);
      color: var(--badge-ok-fg);
    }
    .linha__icone--alerta {
      background: var(--badge-late-bg);
      color: var(--badge-late-fg);
    }
    .linha__titulo {
      font-size: 14px;
      font-weight: var(--font-weight-semibold);
      overflow-wrap: anywhere;
    }
    .linha__detalhe {
      margin-top: 2px;
      font-size: 13px;
      color: var(--muted);
      overflow-wrap: anywhere;
    }
    .linha__hora {
      font-size: 12px;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .linha__paginas {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-top: 16px;
      font-size: 13px;
      color: var(--muted);
    }
    .linha__botoes {
      display: flex;
      gap: 8px;
    }
  `,
  template: `
    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          <ui-skeleton height="320px" />
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar o aluno"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar(id)"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <ui-page-header
          heading="Linha do tempo"
          subtitle="Pagamentos, acessos, treinos, avisos, mensagens e contrato, do mais recente ao mais antigo."
          [breadcrumb]="migalhas()"
          [help]="false"
        />
        <app-abas-da-ficha [alunoId]="id" />

        <div class="linha__filtros" role="group" aria-label="Filtrar por tipo">
          <button
            type="button"
            class="linha__chip"
            [attr.aria-pressed]="store.filtro().length === 0"
            (click)="store.alternarTipo(null)"
          >
            Tudo
          </button>
          @for (tipo of tipos(); track tipo) {
            <button
              type="button"
              class="linha__chip"
              [attr.aria-pressed]="store.filtro().includes(tipo)"
              (click)="store.alternarTipo(tipo)"
            >
              {{ rotulo(tipo) }}
            </button>
          }
        </div>

        <section
          class="linha__cartao"
          aria-label="Eventos"
          [attr.aria-busy]="store.carregandoEventos()"
        >
          @if (store.falhaDosEventos()) {
            <ui-error-state
              heading="Não foi possível carregar a linha do tempo"
              description="Confira a conexão e tente de novo."
              (retry)="store.buscar()"
            />
          } @else if (!store.linha()) {
            <ui-skeleton height="240px" />
          } @else if (dias().length === 0) {
            <ui-empty-state
              heading="Nada por aqui ainda"
              [description]="
                store.filtro().length
                  ? 'Nenhum evento desse tipo. Tente outro filtro.'
                  : 'Os pagamentos, acessos e treinos do aluno aparecem aqui.'
              "
            />
          } @else {
            <p class="linha__total">{{ resumo() }}</p>
            @for (dia of dias(); track dia.chave) {
              <h2 class="linha__dia">{{ dia.rotulo }}</h2>
              <ul class="linha__lista">
                @for (evento of dia.eventos; track evento.id) {
                  <li class="linha__evento">
                    <span
                      class="linha__icone"
                      [class.linha__icone--positivo]="evento.tom === 'positivo'"
                      [class.linha__icone--alerta]="evento.tom === 'alerta'"
                    >
                      <ui-icon
                        [name]="icone(evento.tipo)"
                        [size]="18"
                        [label]="rotulo(evento.tipo)"
                      />
                    </span>
                    <div>
                      <div class="linha__titulo">{{ evento.titulo }}</div>
                      @if (evento.detalhe) {
                        <div class="linha__detalhe">{{ evento.detalhe }}</div>
                      }
                    </div>
                    @if (!evento.diaInteiro) {
                      <time class="linha__hora" [attr.datetime]="evento.quando">{{
                        horaDe(evento)
                      }}</time>
                    }
                  </li>
                }
              </ul>
            }
            @if (store.totalDePaginas() > 1) {
              <nav class="linha__paginas" aria-label="Páginas da linha do tempo">
                <span>Página {{ store.pagina() }} de {{ store.totalDePaginas() }}</span>
                <div class="linha__botoes">
                  <ui-button
                    variant="outline"
                    size="sm"
                    [disabled]="store.pagina() === 1 || store.carregandoEventos()"
                    (click)="store.irParaPagina(store.pagina() - 1)"
                    >Mais recentes</ui-button
                  >
                  <ui-button
                    variant="outline"
                    size="sm"
                    [disabled]="
                      store.pagina() === store.totalDePaginas() || store.carregandoEventos()
                    "
                    (click)="store.irParaPagina(store.pagina() + 1)"
                    >Mais antigos</ui-button
                  >
                </div>
              </nav>
            }
          }
        </section>
      }
    }
  `,
})
export class LinhaDoTempoPage {
  protected readonly store = inject(LinhaDoTempoStore);
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly migalhas = computed<readonly Crumb[]>(() => [
    { label: 'Alunos', link: '/alunos' },
    { label: this.store.aluno()?.nome ?? 'Aluno' },
  ]);

  protected readonly tipos = computed(() => this.store.linha()?.tipos ?? []);

  protected readonly resumo = computed(() => {
    const total = this.store.linha()?.total ?? 0;
    return total === 1 ? '1 evento' : `${total} eventos`;
  });

  /** Os eventos da página agrupados pelo dia (em São Paulo), na ordem em que vieram. */
  protected readonly dias = computed<readonly DiaDaLinha[]>(() => {
    const hoje = diaDe.format(new Date());
    const ontem = diaDe.format(new Date(Date.now() - 86_400_000));
    const dias: { chave: string; rotulo: string; eventos: EventoDaLinhaDoTempo[] }[] = [];
    for (const evento of this.store.linha()?.itens ?? []) {
      const quando = new Date(evento.quando);
      const chave = diaDe.format(quando);
      const ultimo = dias.at(-1);
      if (ultimo?.chave === chave) {
        ultimo.eventos.push(evento);
      } else {
        const rotulo =
          chave === hoje ? 'Hoje' : chave === ontem ? 'Ontem' : diaPorExtenso.format(quando);
        dias.push({ chave, rotulo, eventos: [evento] });
      }
    }
    return dias;
  });

  constructor() {
    this.store.carregar(this.id);
  }

  protected rotulo(tipo: TipoDeEvento): string {
    return TIPO[tipo].rotulo;
  }

  protected icone(tipo: TipoDeEvento): string {
    return TIPO[tipo].icone;
  }

  protected horaDe(evento: EventoDaLinhaDoTempo): string {
    return hora.format(new Date(evento.quando));
  }
}

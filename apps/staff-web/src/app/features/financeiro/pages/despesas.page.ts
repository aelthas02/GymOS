import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import { centavos, formatarBrl } from '@gymos/shared-money';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  NoPermissionState,
  Skeleton,
  ToastService,
} from '@gymos/ui';
import { CabecalhoDoFinanceiro } from '../components/cabecalho-do-financeiro';
import { ESTILOS_DO_FINANCEIRO } from '../components/estilos-do-financeiro';
import { CATEGORIAS, NovoLancamentoModal, SETORES } from '../components/novo-lancamento';
import { DespesasStore } from '../data-access/despesas.store';
import type { Lancamento, NovoLancamento } from '../models/financeiro';

const rotulo = (opcoes: typeof CATEGORIAS, valor: string | null): string =>
  opcoes.find((opcao) => opcao.value === valor)?.label ?? 'Geral';

/**
 * Financeiro › Pagar › Despesas: as despesas lançadas no mês (aluguel, contas e outras), com o
 * total e o "Novo lançamento". A folha fica em Pagar › Funcionários.
 */
@Component({
  selector: 'app-despesas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DespesasStore],
  imports: [
    CabecalhoDoFinanceiro,
    NovoLancamentoModal,
    Button,
    Field,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    Permission,
  ],
  styles: `
    ${ESTILOS_DO_FINANCEIRO}
    .despesas__filtro {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
    }
    .despesas__mes {
      min-height: 40px;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: inherit;
    }
    .despesas__total-rotulo {
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
      color: var(--muted);
    }
    .despesas__total {
      font-size: 28px;
      font-weight: var(--font-weight-bold);
    }
    .despesas__lista {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .despesas__item {
      display: grid;
      grid-template-columns: 64px minmax(0, 1fr) auto;
      gap: 12px;
      align-items: center;
      padding: 12px 0;
      border-top: 1px solid var(--divider);
      font-size: 14px;
    }
    .despesas__data {
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }
    .despesas__descricao {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .despesas__detalhe {
      font-size: 12px;
      color: var(--muted);
    }
    .despesas__valor {
      font-weight: var(--font-weight-semibold);
      font-variant-numeric: tabular-nums;
    }
  `,
  template: `
    <app-cabecalho-do-financeiro
      subtitulo="Despesas lançadas no mês: aluguel, contas e outras saídas."
      (ajuda)="ajuda()"
      (relatorio)="verRelatorio()"
    >
      <ui-button
        *appPermission="'financeiro:criar'"
        acoes
        variant="outline"
        (click)="novoAberto.set(true)"
      >
        Novo lançamento
      </ui-button>
    </app-cabecalho-do-financeiro>

    @if (!podeVer) {
      <ui-no-permission-state />
    } @else {
      <section class="fin-cartao despesas__filtro" aria-label="Mês">
        <ui-field label="Mês">
          <input
            type="month"
            class="despesas__mes"
            [value]="store.mes()"
            (change)="store.escolherMes(valorDe($event))"
          />
        </ui-field>
        @if (store.estado() === 'pronto') {
          <div>
            <div class="despesas__total-rotulo">Total de despesas</div>
            <div class="despesas__total">{{ brl(store.total()) }}</div>
          </div>
        }
      </section>

      @switch (store.estado()) {
        @case ('carregando') {
          <ui-skeleton height="220px" />
        }
        @case ('erro') {
          <ui-error-state
            heading="Não foi possível carregar as despesas"
            description="Verifique a conexão e tente de novo."
            (retry)="store.carregar()"
          />
        }
        @default {
          <section class="fin-cartao" aria-labelledby="despesas-do-mes">
            <div class="fin-cartao__topo">
              <div>
                <h2 id="despesas-do-mes">Despesas do mês</h2>
                <p class="fin-cartao__sub">A folha de pagamento está em Funcionários.</p>
              </div>
            </div>
            @if (store.despesas().length === 0) {
              <ui-empty-state
                heading="Nenhuma despesa neste mês"
                description="Use “Novo lançamento” para registrar aluguel, contas e outras saídas."
              />
            } @else {
              <ul class="despesas__lista">
                @for (despesa of store.despesas(); track despesa.id) {
                  <li class="despesas__item">
                    <span class="despesas__data">{{ dia(despesa.data) }}</span>
                    <span class="despesas__descricao">
                      {{ despesa.descricao || categoria(despesa) }}
                      <div class="despesas__detalhe">
                        {{ categoria(despesa) }} · {{ setor(despesa) }}
                      </div>
                    </span>
                    <span class="despesas__valor">{{ brl(despesa.valorCentavos) }}</span>
                  </li>
                }
              </ul>
            }
          </section>
        }
      }
    }

    <app-novo-lancamento
      [(aberto)]="novoAberto"
      [salvando]="salvando()"
      [falha]="falha()"
      (salvar)="registrar($event)"
    />
  `,
})
export class DespesasPage {
  protected readonly store = inject(DespesasStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly modal = viewChild(NovoLancamentoModal);

  protected readonly podeVer = inject(PERMISSION_CHECKER).pode('financeiro:ver');
  protected readonly novoAberto = signal(false);
  protected readonly salvando = signal(false);
  protected readonly falha = signal<string | null>(null);

  constructor() {
    if (this.podeVer) {
      this.store.carregar();
    }
  }

  protected brl(valor: number): string {
    return formatarBrl(centavos(valor));
  }

  /** `2026-11-05` → `05/11`. */
  protected dia(data: string): string {
    const [, mes, dia] = data.split('-');
    return `${dia}/${mes}`;
  }

  protected categoria(despesa: Lancamento): string {
    return rotulo(CATEGORIAS, despesa.categoria);
  }

  protected setor(despesa: Lancamento): string {
    return despesa.setor ? rotulo(SETORES, despesa.setor) : 'Geral (sem setor)';
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected ajuda(): void {
    this.toast.show({
      message: 'O tutorial do Financeiro está em Caixa › Visão geral.',
      tone: 'info',
    });
  }

  protected verRelatorio(): void {
    void this.router.navigate(['/relatorios'], { queryParams: { origem: 'financeiro' } });
  }

  protected registrar(lancamento: NovoLancamento): void {
    this.salvando.set(true);
    this.falha.set(null);
    this.store.registrar(lancamento).subscribe({
      next: () => {
        this.salvando.set(false);
        this.novoAberto.set(false);
        this.modal()?.limpar();
        this.toast.show({ message: 'Lançamento registrado.', tone: 'success' });
        this.store.carregar();
      },
      error: (erro: unknown) => {
        this.salvando.set(false);
        this.falha.set(
          erro instanceof HttpErrorResponse && erro.status === 422
            ? (erro.error?.message ?? 'Confira os dados do lançamento.')
            : 'Não foi possível registrar agora. Tente de novo em instantes.',
        );
      },
    });
  }
}

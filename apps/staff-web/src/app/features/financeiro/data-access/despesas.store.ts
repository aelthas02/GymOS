import { computed, inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import type { Observable } from 'rxjs';
import type { EstadoDaTela, Lancamento, NovoLancamento } from '../models/financeiro';

const doisDigitos = (n: number): string => String(n).padStart(2, '0');

/** Mês corrente como `2026-11` (o valor do `<input type="month">`). */
export function mesAtual(hoje = new Date()): string {
  return `${hoje.getFullYear()}-${doisDigitos(hoje.getMonth() + 1)}`;
}

/** `2026-02` → primeiro e último dia do mês (`2026-02-01` a `2026-02-28`). */
export function diasDoMes(mes: string): { de: string; ate: string } {
  const [ano = 0, numero = 1] = mes.split('-').map(Number);
  const ultimo = new Date(ano, numero, 0).getDate();
  return { de: `${mes}-01`, ate: `${mes}-${doisDigitos(ultimo)}` };
}

/** Store de `/financeiro/pagar/despesas`: as despesas lançadas no mês escolhido. */
@Injectable()
export class DespesasStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly mes = signal(mesAtual());
  private readonly lancamentos = signal<readonly Lancamento[]>([]);

  readonly despesas = computed(() => this.lancamentos().filter((l) => l.tipo === 'despesa'));
  readonly total = computed(() => this.despesas().reduce((soma, l) => soma + l.valorCentavos, 0));

  carregar(): void {
    this.estado.set('carregando');
    this.api.get('/api/financeiro/lancamentos', { consulta: diasDoMes(this.mes()) }).subscribe({
      next: (lancamentos) => {
        this.lancamentos.set(lancamentos);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  escolherMes(mes: string): void {
    if (!/^\d{4}-\d{2}$/.test(mes)) {
      return;
    }
    this.mes.set(mes);
    this.carregar();
  }

  registrar(lancamento: NovoLancamento): Observable<Lancamento> {
    return this.api.post('/api/financeiro/lancamentos', lancamento);
  }
}

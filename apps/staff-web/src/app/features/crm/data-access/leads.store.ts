import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import type { Observable } from 'rxjs';

export type Lead = Schemas['LeadDto'];
export type SituacaoDoLead = Lead['situacao'];
export type NovoLead = Schemas['NovoLeadDto'];
export type EstadoDaTela = 'carregando' | 'pronto' | 'erro' | 'sem-permissao';

const POR_PAGINA = 20;

/** Store da lista de leads: filtro por situação, paginação por cursor e as ações. */
@Injectable()
export class LeadsStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly fim = inject(DestroyRef);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly itens = signal<readonly Lead[]>([]);
  readonly cursor = signal<string | null>(null);
  readonly situacao = signal<SituacaoDoLead | null>(null);
  readonly carregandoMais = signal(false);
  private versao = 0;

  carregar(): void {
    const versao = ++this.versao;
    this.estado.set('carregando');
    this.buscar()
      .pipe(takeUntilDestroyed(this.fim))
      .subscribe({
        next: (pagina) => {
          if (versao !== this.versao) {
            return;
          }
          this.itens.set(pagina.itens);
          this.cursor.set(pagina.proximoCursor);
          this.estado.set('pronto');
        },
        error: (erro: unknown) =>
          versao === this.versao &&
          this.estado.set(
            erro instanceof HttpErrorResponse && erro.status === 403 ? 'sem-permissao' : 'erro',
          ),
      });
  }

  filtrar(situacao: SituacaoDoLead | null): void {
    this.situacao.set(situacao);
    this.carregar();
  }

  carregarMais(): void {
    const cursor = this.cursor();
    if (!cursor || this.carregandoMais()) {
      return;
    }
    const versao = this.versao;
    this.carregandoMais.set(true);
    this.buscar(cursor)
      .pipe(takeUntilDestroyed(this.fim))
      .subscribe({
        next: (pagina) => {
          this.carregandoMais.set(false);
          if (versao === this.versao) {
            this.itens.update((atual) => [...atual, ...pagina.itens]);
            this.cursor.set(pagina.proximoCursor);
          }
        },
        error: () => this.carregandoMais.set(false),
      });
  }

  private buscar(cursor?: string): Observable<Schemas['PaginaDeLeadsDto']> {
    return this.api.get('/api/leads', {
      consulta: {
        limite: POR_PAGINA,
        situacao: this.situacao() ?? undefined,
        cursor,
      } as never,
    });
  }

  obter(id: string): Observable<Lead> {
    return this.api.get('/api/leads/{id}', { caminho: { id } });
  }

  criar(lead: NovoLead): Observable<Lead> {
    return this.api.post('/api/leads', lead);
  }

  /** Com texto, envia pelo WhatsApp; sem ele, só marca como respondido. */
  responder(id: string, mensagem?: string): Observable<Lead> {
    return this.api.post('/api/leads/{id}/resposta', mensagem ? { mensagem } : {}, {
      caminho: { id },
    });
  }

  perder(id: string): Observable<Lead> {
    return this.api.post('/api/leads/{id}/perda', undefined as never, { caminho: { id } });
  }

  substituir(lead: Lead): void {
    this.itens.update((atual) => atual.map((item) => (item.id === lead.id ? lead : item)));
  }
}

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API, URL_BASE_DA_API } from '@gymos/api-contracts';
import type { Observable } from 'rxjs';
import type { Atividade, FiltrosDoLog, PeriodoDoLog } from '../models/log';

export type EstadoDoLog = 'carregando' | 'pronto' | 'erro' | 'sem-permissao';

const PADRAO: FiltrosDoLog = { usuarioId: '', modulo: '', periodo: '7', tipo: 'destaque' };

const DIA_EM_MS = 24 * 60 * 60 * 1000;

/** Início do período: "agora" menos N dias (a API trata `de` como inclusivo). */
export function inicioDoPeriodo(periodo: PeriodoDoLog, agora: Date): string {
  return new Date(agora.getTime() - Number(periodo) * DIA_EM_MS).toISOString();
}

/** Estado da tela Log de atividades: filtros (aplicados no servidor), páginas por cursor e exportação. */
@Injectable()
export class LogStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly http = inject(HttpClient);
  private readonly base = inject(URL_BASE_DA_API);

  readonly estado = signal<EstadoDoLog>('carregando');
  readonly atividades = signal<readonly Atividade[]>([]);
  readonly proximoCursor = signal<string | null>(null);
  readonly carregandoMais = signal(false);
  /** Filtros editados na tela; só valem para a consulta depois de "Aplicar". */
  readonly filtros = signal<FiltrosDoLog>(PADRAO);
  private aplicados: FiltrosDoLog = PADRAO;
  /** Início do período da consulta em curso: o mesmo em todas as páginas. */
  private de = '';
  /** Muda a cada consulta nova; a resposta de uma consulta anterior é ignorada. */
  private geracao = 0;

  /** Usuários que já apareceram no log: a API ainda não lista os usuários do painel (T26b, desvios). */
  readonly usuarios = signal<readonly { readonly id: string; readonly nome: string }[]>([]);

  readonly vazio = computed(() => this.estado() === 'pronto' && this.atividades().length === 0);

  editar(parcial: Partial<FiltrosDoLog>): void {
    this.filtros.update((atuais) => ({ ...atuais, ...parcial }));
  }

  /** Carrega a primeira página com os filtros editados. */
  aplicar(): void {
    this.aplicados = this.filtros();
    this.carregar();
  }

  carregar(): void {
    const geracao = ++this.geracao;
    this.de = inicioDoPeriodo(this.aplicados.periodo, new Date());
    this.carregandoMais.set(false);
    this.estado.set('carregando');
    this.api.get('/api/auditoria/atividades', { consulta: this.consulta(null) }).subscribe({
      next: (pagina) => {
        if (geracao !== this.geracao) {
          return;
        }
        this.atividades.set(pagina.itens);
        this.proximoCursor.set(pagina.proximoCursor);
        this.lembrarOpcoes(pagina.itens);
        this.estado.set('pronto');
      },
      error: (falha: unknown) => {
        if (geracao === this.geracao) {
          this.estado.set(
            falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro',
          );
        }
      },
    });
  }

  carregarMais(): void {
    const cursor = this.proximoCursor();
    if (!cursor || this.carregandoMais()) {
      return;
    }
    const geracao = this.geracao;
    this.carregandoMais.set(true);
    this.api.get('/api/auditoria/atividades', { consulta: this.consulta(cursor) }).subscribe({
      next: (pagina) => {
        if (geracao !== this.geracao) {
          return;
        }
        this.atividades.update((atuais) => [...atuais, ...pagina.itens]);
        this.proximoCursor.set(pagina.proximoCursor);
        this.lembrarOpcoes(pagina.itens);
        this.carregandoMais.set(false);
      },
      error: () => this.carregandoMais.set(false),
    });
  }

  /** CSV com os mesmos filtros (o cliente gerado só fala JSON). */
  exportar(): Observable<Blob> {
    return this.http.get(`${this.base}/api/auditoria/atividades/exportar`, {
      params: this.filtrosAplicados(),
      responseType: 'blob',
    });
  }

  private filtrosAplicados() {
    const { usuarioId, modulo, tipo } = this.aplicados;
    return {
      ...(usuarioId ? { usuarioId } : {}),
      ...(modulo ? { modulo } : {}),
      de: this.de,
      tipo,
    };
  }

  private consulta(cursor: string | null) {
    return { ...this.filtrosAplicados(), limite: 50, ...(cursor ? { cursor } : {}) };
  }

  private lembrarOpcoes(itens: readonly Atividade[]): void {
    this.usuarios.update((atuais) => {
      const novos = itens
        .filter((item) => item.quemId && !atuais.some((u) => u.id === item.quemId))
        .map((item) => ({ id: item.quemId as string, nome: item.quem }));
      return novos.length === 0
        ? atuais
        : [
            ...atuais,
            ...novos.filter((n, i, todos) => todos.findIndex((t) => t.id === n.id) === i),
          ];
    });
  }
}

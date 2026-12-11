import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import type { Aluno, EstadoDaTela, LinhaDoTempo, TipoDeEvento } from '../models/aluno';

export const EVENTOS_POR_PAGINA = 20;

/**
 * Dados de `/alunos/:id/linha-do-tempo`: o aluno (para o cabeçalho) e uma página da linha do
 * tempo com o filtro de tipo. Trocar o filtro volta para a primeira página.
 */
@Injectable()
export class LinhaDoTempoStore {
  private readonly api = inject(CLIENTE_DA_API);
  private alunoId = '';

  readonly estado = signal<EstadoDaTela>('carregando');
  /** Só a lista recarrega (filtro, página): o cabeçalho fica. */
  readonly carregandoEventos = signal(false);
  readonly falhaDosEventos = signal(false);
  readonly aluno = signal<Aluno | null>(null);
  readonly linha = signal<LinhaDoTempo | null>(null);
  /** Vazio: todos os tipos. */
  readonly filtro = signal<readonly TipoDeEvento[]>([]);
  readonly pagina = signal(1);

  readonly totalDePaginas = computed(() => {
    const linha = this.linha();
    return linha ? Math.max(1, Math.ceil(linha.total / linha.limite)) : 1;
  });

  carregar(id: string): void {
    this.alunoId = id;
    this.estado.set('carregando');
    this.api.get('/api/alunos/{id}', { caminho: { id } }).subscribe({
      next: (aluno) => {
        this.aluno.set(aluno);
        this.estado.set('pronto');
        this.buscar();
      },
      error: (falha: unknown) =>
        this.estado.set(
          falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro',
        ),
    });
  }

  alternarTipo(tipo: TipoDeEvento | null): void {
    if (tipo === null) {
      this.filtro.set([]);
    } else {
      const atual = this.filtro();
      this.filtro.set(atual.includes(tipo) ? atual.filter((t) => t !== tipo) : [...atual, tipo]);
    }
    this.pagina.set(1);
    this.buscar();
  }

  irParaPagina(pagina: number): void {
    this.pagina.set(Math.min(Math.max(1, pagina), this.totalDePaginas()));
    this.buscar();
  }

  buscar(): void {
    this.carregandoEventos.set(true);
    this.falhaDosEventos.set(false);
    const filtro = this.filtro();
    this.api
      .get('/api/alunos/{alunoId}/linha-do-tempo', {
        caminho: { alunoId: this.alunoId },
        consulta: {
          pagina: this.pagina(),
          limite: EVENTOS_POR_PAGINA,
          ...(filtro.length ? { tipos: filtro.join(',') } : {}),
        },
      })
      .subscribe({
        next: (linha) => {
          this.linha.set(linha);
          this.carregandoEventos.set(false);
        },
        error: () => {
          this.carregandoEventos.set(false);
          this.falhaDosEventos.set(true);
        },
      });
  }
}

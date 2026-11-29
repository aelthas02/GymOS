import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, type Observable, type Subscription } from 'rxjs';
import { mensagemDaApi } from '../utils/erros';

export type EstadoDoBloco = 'carregando' | 'pronto' | 'erro' | 'sem-permissao';

/**
 * Dados de um bloco de Configurações: leitura (com os estados obrigatórios) e gravação, que troca os
 * dados pelo que a API devolve. Criado como campo do store do bloco (usa `inject`).
 */
export class Recurso<T> {
  private readonly destroyRef = inject(DestroyRef);
  private leitura: Subscription | null = null;

  readonly estado = signal<EstadoDoBloco>('carregando');
  readonly dados = signal<T | null>(null);
  readonly salvando = signal(false);
  readonly erroAoSalvar = signal<string | null>(null);

  constructor(private readonly ler: () => Observable<T>) {}

  carregar(): void {
    this.estado.set('carregando');
    this.leitura?.unsubscribe();
    this.leitura = this.ler()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dados) => {
          this.dados.set(dados);
          this.estado.set('pronto');
        },
        error: (falha: unknown) =>
          this.estado.set(
            falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro',
          ),
      });
  }

  /** Grava; `aoSalvar` só roda no sucesso e o motivo da falha fica em `erroAoSalvar`. */
  salvar(requisicao: Observable<T>, mensagemPadrao: string, aoSalvar: (salvo: T) => void): void {
    if (this.salvando()) {
      return;
    }
    this.salvando.set(true);
    this.erroAoSalvar.set(null);
    requisicao
      .pipe(
        finalize(() => this.salvando.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (salvo) => {
          this.dados.set(salvo);
          aoSalvar(salvo);
        },
        error: (falha: unknown) => this.erroAoSalvar.set(mensagemDaApi(falha, mensagemPadrao)),
      });
  }
}

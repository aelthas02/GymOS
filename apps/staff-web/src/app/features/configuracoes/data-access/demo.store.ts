import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { finalize } from 'rxjs';
import { mensagemDaApi } from '../utils/erros';

export type LinkDeDemo = Schemas['LinkDeDemoDto'];

/** `indisponivel`: a academia não vende a demonstração, e o bloco nem aparece. */
export type EstadoDosLinks = 'carregando' | 'pronto' | 'erro' | 'indisponivel';

/** Bloco "Link de demonstração" (D5). */
@Injectable()
export class DemoStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly destroyRef = inject(DestroyRef);

  readonly estado = signal<EstadoDosLinks>('carregando');
  readonly links = signal<LinkDeDemo[]>([]);
  /** O último link gerado nesta tela: a API não o devolve de novo. */
  readonly gerado = signal<string | null>(null);
  readonly gerando = signal(false);
  readonly revogando = signal<string | null>(null);
  readonly erro = signal<string | null>(null);

  carregar(): void {
    this.api
      .get('/api/demo/links')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (links) => {
          this.links.set(links);
          this.estado.set('pronto');
        },
        error: (falha: unknown) =>
          this.estado.set(
            falha instanceof HttpErrorResponse && [403, 404].includes(falha.status)
              ? 'indisponivel'
              : 'erro',
          ),
      });
  }

  gerar(horas: number): void {
    if (this.gerando()) {
      return;
    }
    this.gerando.set(true);
    this.erro.set(null);
    this.api
      .post('/api/demo/links', { horas })
      .pipe(
        finalize(() => this.gerando.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ url }) => {
          this.gerado.set(url);
          this.carregar();
        },
        error: (falha: unknown) =>
          this.erro.set(mensagemDaApi(falha, 'Não foi possível gerar o link.')),
      });
  }

  revogar(id: string): void {
    if (this.revogando()) {
      return;
    }
    this.revogando.set(id);
    this.erro.set(null);
    this.api
      .post('/api/demo/links/{id}/revogar', undefined as never, { caminho: { id } })
      .pipe(
        finalize(() => this.revogando.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          // O link à mostra pode ser o revogado.
          this.gerado.set(null);
          this.carregar();
        },
        error: (falha: unknown) =>
          this.erro.set(mensagemDaApi(falha, 'Não foi possível revogar o link.')),
      });
  }
}

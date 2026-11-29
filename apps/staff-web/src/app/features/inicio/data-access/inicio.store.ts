import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { forkJoin } from 'rxjs';

export type PendenciaDoInicio = Schemas['PendenciaDoInicioDto'];
export type HojeNaAcademia = Schemas['HojeNaAcademiaDto'];
export type EstadoDaTela = 'carregando' | 'erro' | 'sem-permissao' | 'pronto';

@Injectable()
export class InicioStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly destroyRef = inject(DestroyRef);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly pendencias = signal<readonly PendenciaDoInicio[]>([]);
  readonly hoje = signal<HojeNaAcademia | null>(null);

  carregar(): void {
    this.estado.set('carregando');
    forkJoin({
      pendencias: this.api.get('/api/inicio/pendencias'),
      hoje: this.api.get('/api/inicio/hoje'),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ pendencias, hoje }) => {
          this.pendencias.set(pendencias);
          this.hoje.set(hoje);
          this.estado.set('pronto');
        },
        error: (falha: unknown) =>
          this.estado.set(
            falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro',
          ),
      });
  }
}

import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';

export type EstadoDoRecurso = 'carregando' | 'pronto' | 'erro' | 'sem-permissao';

/**
 * Leitura de uma tela: os dados e o estado para os quatro estados obrigatórios. Ao recarregar com
 * dados na mão, a tela continua neles (sem piscar o esqueleto) e uma falha não os apaga.
 */
export function criarRecurso<T>(buscar: () => Observable<T>) {
  const dados = signal<T | null>(null);
  const estado = signal<EstadoDoRecurso>('carregando');

  async function carregar(): Promise<void> {
    if (dados() === null) {
      estado.set('carregando');
    }
    try {
      dados.set(await firstValueFrom(buscar()));
      estado.set('pronto');
    } catch (erro) {
      if (dados() !== null) {
        return;
      }
      estado.set(
        erro instanceof HttpErrorResponse && erro.status === 403 ? 'sem-permissao' : 'erro',
      );
    }
  }

  return { dados: dados.asReadonly(), estado: estado.asReadonly(), carregar };
}

export type Recurso<T> = ReturnType<typeof criarRecurso<T>>;

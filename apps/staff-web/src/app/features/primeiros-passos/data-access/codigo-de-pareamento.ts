import { inject, Injectable } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { type Observable, of, tap } from 'rxjs';

export type CodigoDePareamento = Schemas['CodigoDePareamentoDto'];

/**
 * O código vale 30 minutos e gerar outro invalida o anterior: enquanto o painel está aberto, Voltar
 * e avançar mostram o mesmo código.
 */
@Injectable({ providedIn: 'root' })
export class CodigoEmUso {
  private readonly api = inject(CLIENTE_DA_API);
  private atual: CodigoDePareamento | null = null;

  obter(): Observable<CodigoDePareamento> {
    if (this.atual && Date.parse(this.atual.expiraEm) > Date.now()) {
      return of(this.atual);
    }
    return this.api
      .post('/api/agentes-da-catraca/codigos', undefined as never)
      .pipe(tap((codigo) => (this.atual = codigo)));
  }
}

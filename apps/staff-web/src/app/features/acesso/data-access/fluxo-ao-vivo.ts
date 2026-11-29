import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { type EventoSse, FluxoSse } from '../../../core/fluxo-sse';
import type { MensagemAoVivo } from '../models/acesso';

export type EventoDoFluxo = EventoSse<MensagemAoVivo>;

/** SSE de "Acessos de agora" e de "Chegando agora" (a leitura do fluxo é do `FluxoSse`). */
@Injectable({ providedIn: 'root' })
export class FluxoAoVivo {
  private readonly sse = inject(FluxoSse);

  ouvir(): Observable<EventoDoFluxo> {
    return this.sse.ouvir<MensagemAoVivo>('/api/acesso/ao-vivo/stream', ['acesso', 'dispositivo']);
  }
}

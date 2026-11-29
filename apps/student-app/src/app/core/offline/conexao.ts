import { DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';

/** Se o aparelho tem rede (`navigator.onLine`), como signal. */
@Injectable({ providedIn: 'root' })
export class Conexao {
  private readonly janela = inject(DOCUMENT).defaultView;
  private readonly estado = signal(this.janela?.navigator.onLine ?? true);

  readonly online = this.estado.asReadonly();

  constructor() {
    const janela = this.janela;
    if (!janela) {
      return;
    }
    const atualizar = () => this.estado.set(janela.navigator.onLine);
    janela.addEventListener('online', atualizar);
    janela.addEventListener('offline', atualizar);
    inject(DestroyRef).onDestroy(() => {
      janela.removeEventListener('online', atualizar);
      janela.removeEventListener('offline', atualizar);
    });
  }
}

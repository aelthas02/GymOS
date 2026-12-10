import { DOCUMENT, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { firstValueFrom } from 'rxjs';

/**
 * Selo do sino (E2): quantos avisos o aluno ainda não leu. Atualiza quando o app volta a ficar
 * visível e quando a tela de avisos marca algo como lido. Sem rede, mantém o último número.
 */
@Injectable({ providedIn: 'root' })
export class ContadorDeAvisos {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly documento = inject(DOCUMENT);
  private readonly total = signal(0);
  private ouvindo = false;

  readonly naoLidos = this.total.asReadonly();

  /** Começa a acompanhar a volta ao app; chamado pela moldura logada. */
  acompanhar(destroyRef: DestroyRef): void {
    if (this.ouvindo) {
      return;
    }
    this.ouvindo = true;
    const aoVoltar = (): void => {
      if (this.documento.visibilityState === 'visible') {
        void this.atualizar();
      }
    };
    this.documento.addEventListener('visibilitychange', aoVoltar);
    destroyRef.onDestroy(() => {
      this.documento.removeEventListener('visibilitychange', aoVoltar);
      this.ouvindo = false;
    });
  }

  async atualizar(): Promise<void> {
    try {
      const { naoLidos } = await firstValueFrom(this.api.get('/api/app/avisos/contador'));
      this.total.set(naoLidos);
    } catch {
      // Sem conexão ou sessão: fica o último número.
    }
  }

  /** A lista de avisos já traz o total; evita uma segunda chamada. */
  definir(naoLidos: number): void {
    this.total.set(naoLidos);
  }
}

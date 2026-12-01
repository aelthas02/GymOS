import { DOCUMENT, inject, Injectable, isDevMode } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, EMPTY } from 'rxjs';
import { ehLinkInterno } from '../link-interno';
import { AuthStore, ehSessaoRecusada } from '../sessao/auth.store';

const ARQUIVO_DO_APP = /\.(js|css|woff2)$/;

/**
 * Registra `public/sw.js` e conversa com ele: entrega a lista do que o app carregou (para o shell
 * abrir sem rede, inclusive os chunks das abas), abre o link do aviso tocado e renova a sessão
 * quando a atualização do treino em segundo plano leva 401. Só nos builds otimizados: no
 * `nx serve` o cache atrapalharia.
 */
@Injectable({ providedIn: 'root' })
export class ServiceWorkerDoApp {
  private readonly documento = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthStore);

  iniciar(): void {
    const container = navigator.serviceWorker;
    if (isDevMode() || !container) {
      return;
    }
    container.addEventListener('message', (evento: MessageEvent) => this.receber(evento.data));
    container.startMessages();
    void container
      // Relativo ao <base href>: /sw.js na raiz, /aluno/sw.js na demo.
      .register('sw.js', { updateViaCache: 'none' })
      .then(() => container.ready)
      .then((registro) => this.guardarOQueCarregou(registro))
      .catch(() => undefined);
  }

  private receber(mensagem: { tipo?: string; link?: unknown } | undefined): void {
    if (mensagem?.tipo === 'abrir-link' && ehLinkInterno(mensagem.link)) {
      void this.router.navigateByUrl(mensagem.link);
    }
    if (mensagem?.tipo === 'sessao-vencida') {
      this.auth
        .renovar()
        .pipe(
          catchError((erro: unknown) =>
            ehSessaoRecusada(erro) ? this.auth.sessaoExpirada() : EMPTY,
          ),
        )
        .subscribe({ error: () => undefined });
    }
  }

  /** Os arquivos já carregados e os que ainda vierem (as abas, pré-carregadas em seguida). */
  private guardarOQueCarregou(registro: ServiceWorkerRegistration): void {
    const origem = this.documento.location.origin;
    const enviar = (urls: string[]) => {
      const nossos = urls.filter((url) => {
        const { origin, pathname } = new URL(url, origem);
        return origin === origem && ARQUIVO_DO_APP.test(pathname);
      });
      if (nossos.length > 0) {
        registro.active?.postMessage({ tipo: 'guardar', urls: nossos });
      }
    };
    new PerformanceObserver((lista) =>
      enviar(lista.getEntries().map((entrada) => entrada.name)),
    ).observe({ type: 'resource', buffered: true });
  }
}

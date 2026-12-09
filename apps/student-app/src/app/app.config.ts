import { APP_BASE_HREF } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  PreloadAllModules,
  provideRouter,
  withPreloading,
  withViewTransitions,
} from '@angular/router';
import { correlationIdInterceptor, provideSentry } from '@gymos/shared-ambiente';
import { environment } from '../environments/environment';
import { appRoutes } from './app.routes';
import { animarSaidaDasJanelas } from './core/animacoes/saida';
import { aoTrocarDeTela } from './core/animacoes/transicao-de-tela';
import { InstalacaoDoApp } from './core/pwa/instalacao';
import { ServiceWorkerDoApp } from './core/pwa/service-worker';
import { provideAcesso } from './core/sessao/acesso';
import { academiaInterceptor } from './core/sessao/academia-atual';
import { authInterceptor } from './core/sessao/auth.interceptor';
import { modoDemoInterceptor } from './core/sessao/modo-demo';
import { TenantStore } from './core/tenant/tenant.store';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // As telas vivem em /app/*. Isto só muda o endereço das rotas: os arquivos seguem o <base href>
    // ("/" ou "/app/" na demo). Um endereço antigo (/entrar, um link de e-mail) abre a mesma rota e o
    // roteador reescreve a barra para /app/....
    { provide: APP_BASE_HREF, useValue: '/app/' },
    // Todas as abas são baixadas depois da primeira tela, para abrirem também sem rede.
    provideRouter(
      appRoutes,
      withPreloading(PreloadAllModules),
      withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated: aoTrocarDeTela }),
    ),
    provideHttpClient(
      withInterceptors([
        correlationIdInterceptor,
        modoDemoInterceptor,
        academiaInterceptor,
        authInterceptor,
      ]),
    ),
    ...provideSentry(environment),
    ...provideAcesso(),
    provideAppInitializer(() => {
      // O `beforeinstallprompt` pode chegar antes de qualquer tela pedir o serviço.
      inject(InstalacaoDoApp);
      animarSaidaDasJanelas();
      inject(ServiceWorkerDoApp).iniciar();
      // Identidade e tema da academia antes da primeira tela (Entrar já aparece com a cor dela).
      return inject(TenantStore).carregar();
    }),
  ],
};

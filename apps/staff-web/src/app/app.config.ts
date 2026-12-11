import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { correlationIdInterceptor, provideSentry } from '@gymos/shared-ambiente';
import { ThemeService } from '@gymos/ui';
import { environment } from '../environments/environment';
import { appRoutes } from './app.routes';
import { providePrimeirosPassos } from './core/primeiros-passos';
import { provideAcesso } from './core/sessao/acesso';
import { academiaInterceptor } from './core/sessao/academia-atual';
import { authInterceptor } from './core/sessao/auth.interceptor';
import { TenantStore } from './core/tenant/tenant.store';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(appRoutes),
    provideHttpClient(
      withInterceptors([correlationIdInterceptor, academiaInterceptor, authInterceptor]),
    ),
    ...provideSentry(environment),
    ...provideAcesso(),
    providePrimeirosPassos(),
    // Identidade e tema da academia antes da primeira tela (Entrar já aparece com a cor dela).
    provideAppInitializer(() => inject(TenantStore).carregar()),
    // Modo escuro: a escolha salva neste navegador ou, sem escolha, o do sistema.
    provideAppInitializer(() => inject(ThemeService).initMode()),
  ],
};

import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { FEATURE_FLAGS } from '@gymos/shared-forms';
import { map } from 'rxjs';
import { AuthStore } from './auth.store';

/**
 * Rota só com sessão: recupera pelo refresh e, sem ela, vai para `/entrar`, guardando o destino (o
 * link de um aviso, por exemplo) para depois da entrada.
 */
export const authGuard: CanActivateFn = (_rota, estado) => {
  const router = inject(Router);
  return inject(AuthStore)
    .restaurar()
    .pipe(
      map(
        (ativa) =>
          ativa ||
          router.createUrlTree(['/entrar'], {
            queryParams: estado.url === '/inicio' ? {} : { voltar: estado.url },
          }),
      ),
    );
};

/** `featureFlagGuard('loja')`: com o módulo desligado, a aba não existe e a rota leva ao Início. */
export function featureFlagGuard(flag: string): CanActivateFn {
  return () => inject(FEATURE_FLAGS).ativa(flag) || inject(Router).parseUrl('/inicio');
}

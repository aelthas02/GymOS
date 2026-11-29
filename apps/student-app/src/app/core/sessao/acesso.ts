import { inject, type Provider } from '@angular/core';
import {
  FEATURE_FLAGS,
  PERMISSION_CHECKER,
  type FeatureFlags,
  type PermissionChecker,
} from '@gymos/shared-forms';
import { AuthStore } from './auth.store';

/**
 * Liga `*appPermission` e `*appFeatureFlag` (T09) ao perfil do aluno. O aluno não tem permissões do
 * painel (a lista vem vazia); os módulos são os que a academia contratou.
 */
export function provideAcesso(): Provider[] {
  return [
    {
      provide: PERMISSION_CHECKER,
      useFactory: (): PermissionChecker => {
        const auth = inject(AuthStore);
        return {
          pode: (permissao) => auth.perfil()?.permissoes.includes(permissao) ?? false,
        };
      },
    },
    {
      provide: FEATURE_FLAGS,
      useFactory: (): FeatureFlags => {
        const auth = inject(AuthStore);
        return { ativa: (flag) => (auth.modulos() as readonly string[]).includes(flag) };
      },
    },
  ];
}

import { inject, InjectionToken, type Provider } from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import { catchError, map, type Observable, of } from 'rxjs';

/**
 * Diz se a academia já concluiu os primeiros passos. O app registra a implementação real
 * (`providePrimeirosPassos`); sem ela vale "concluído" e o login vai direto para o Início.
 */
export const PRIMEIROS_PASSOS_CONCLUIDOS = new InjectionToken<() => Observable<boolean>>(
  'PRIMEIROS_PASSOS_CONCLUIDOS',
  { factory: () => () => of(true) },
);

/** Retoma de onde parou. */
export const ROTA_DOS_PRIMEIROS_PASSOS = '/primeiros-passos';
export const ROTA_INICIAL = '/inicio';

/** Quem faz os primeiros passos é quem pode mudar a identidade da academia (o Administrador). */
export const PERMISSAO_DOS_PRIMEIROS_PASSOS = 'configuracoes.identidade:editar';

/**
 * Pergunta à API se a academia está configurada. Quem não configura a academia entra direto no
 * Início, e uma falha na consulta não prende ninguém fora do painel.
 */
export function providePrimeirosPassos(): Provider {
  return {
    provide: PRIMEIROS_PASSOS_CONCLUIDOS,
    useFactory: () => {
      const api = inject(CLIENTE_DA_API);
      const permissoes = inject(PERMISSION_CHECKER);
      return (): Observable<boolean> =>
        permissoes.pode(PERMISSAO_DOS_PRIMEIROS_PASSOS)
          ? api.get('/api/primeiros-passos').pipe(
              map((estado) => estado.concluido),
              catchError(() => of(true)),
            )
          : of(true);
    },
  };
}

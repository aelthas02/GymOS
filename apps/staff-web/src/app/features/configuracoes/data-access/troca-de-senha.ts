import { InjectionToken, inject } from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import type { Observable } from 'rxjs';

/** Troca a senha do próprio login; a API confere a senha atual. */
export type TrocaDeSenha = (senhaAtual: string, novaSenha: string) => Observable<unknown>;

/**
 * `POST /auth/staff/senha` (E3): confere a senha atual, encerra as outras sessões e vale só para o
 * login desta academia. Com `null`, o bloco "Alterar senha" fica oculto (fixtures sem a API).
 */
export const TROCA_DE_SENHA = new InjectionToken<TrocaDeSenha | null>('TROCA_DE_SENHA', {
  providedIn: 'root',
  factory: () => {
    const api = inject(CLIENTE_DA_API);
    return (senhaAtual, novaSenha) => api.post('/api/auth/staff/senha', { senhaAtual, novaSenha });
  },
});

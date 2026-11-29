import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';

/** Troca a senha do próprio login; a API confere a senha atual. */
export type TrocaDeSenha = (senhaAtual: string, novaSenha: string) => Observable<unknown>;

/**
 * A API ainda não tem a troca de senha do usuário logado (só a redefinição por e-mail). Enquanto o
 * valor for `null`, o bloco "Alterar senha" fica oculto; quem entregar o endpoint o fornece aqui.
 */
export const TROCA_DE_SENHA = new InjectionToken<TrocaDeSenha | null>('TROCA_DE_SENHA', {
  providedIn: 'root',
  factory: () => null,
});

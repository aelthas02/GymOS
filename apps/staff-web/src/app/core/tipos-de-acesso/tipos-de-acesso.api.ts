import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { URL_BASE_DA_API } from '@gymos/api-contracts';
import type { Observable } from 'rxjs';

/** Chave do tipo padrão que não entra no painel (o funcionário fica só no cadastro). */
export const CHAVE_SEM_ACESSO = 'sem-acesso';

/** Chave do tipo padrão que tem tudo e não se edita (evita a academia ficar sem administrador). */
export const CHAVE_ADMINISTRADOR = 'administrador';

/** Tipo de acesso como a tela Permissões o mostra. */
export interface TipoDeAcesso {
  readonly id: string;
  readonly nome: string;
  /** Só os tipos padrão têm chave; os criados pela academia, não. */
  readonly chave: string | null;
  /** Funcionários com este tipo (a contagem do menu lateral). */
  readonly funcionarios: number;
  /** Permissões `modulo:acao` do catálogo do T12. */
  readonly permissoes: readonly string[];
}

/**
 * CONTRATO PROVISÓRIO. A API ainda não expõe o CRUD de tipos de acesso (pendência do T12 que o ticket
 * T26b assumiu como "já existe"; ver `docs/design/inconsistencias.md`). Enquanto os endpoints não entram no
 * `openapi.json`, este serviço fala com eles direto pelo `HttpClient`, com o contrato proposto abaixo;
 * quando entrarem, troca-se por `CLIENTE_DA_API` e os tipos passam a vir de `Schemas`.
 *
 * - `GET  /api/tipos-de-acesso` → `TipoDeAcesso[]` (precisa de `permissoes:ver` ou `equipe:ver`, porque a
 *   tela Equipe também escolhe o tipo do funcionário);
 * - `POST /api/tipos-de-acesso` `{ nome }` → `TipoDeAcesso` (sem permissões; 409 se o nome já existe);
 * - `PUT  /api/tipos-de-acesso/{id}` `{ permissoes }` → `TipoDeAcesso`; audita "Alterou permissão"
 *   (`alterou-permissao`, sensível) e recusa o Administrador e o "Sem acesso".
 */
@Injectable({ providedIn: 'root' })
export class TiposDeAcessoApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(URL_BASE_DA_API);

  listar(): Observable<TipoDeAcesso[]> {
    return this.http.get<TipoDeAcesso[]>(`${this.base}/api/tipos-de-acesso`);
  }

  criar(nome: string): Observable<TipoDeAcesso> {
    return this.http.post<TipoDeAcesso>(`${this.base}/api/tipos-de-acesso`, { nome });
  }

  salvarPermissoes(id: string, permissoes: readonly string[]): Observable<TipoDeAcesso> {
    return this.http.put<TipoDeAcesso>(
      `${this.base}/api/tipos-de-acesso/${encodeURIComponent(id)}`,
      {
        permissoes,
      },
    );
  }
}

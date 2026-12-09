import { inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { ThemeService, tokens } from '@gymos/ui';
import { catchError, map, type Observable, of, tap } from 'rxjs';
import { AcademiaAtual } from '../sessao/academia-atual';

export type IdentidadeDoTenant = Schemas['IdentidadeDoTenantDto'];

/**
 * Identidade da academia (`GET /public/tenant`): a do subdomínio ou, no login único, a da sessão
 * (cabeçalho x-gymos-academia). Sem academia (domínio único, antes de entrar), a marca GymOS neutra.
 */
@Injectable({ providedIn: 'root' })
export class TenantStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly tema = inject(ThemeService);
  private readonly academia = inject(AcademiaAtual);
  private readonly dados = signal<IdentidadeDoTenant | null>(null);

  readonly identidade = this.dados.asReadonly();

  /** Aplica a cor da academia no tema. Academia não encontrada volta ao tema padrão (neutro). */
  carregar(): Observable<void> {
    return this.api.get('/api/public/tenant').pipe(
      tap((identidade) => this.aplicar(identidade)),
      map(() => undefined),
      catchError(() => {
        this.dados.set(null);
        this.tema.setAccent(tokens.accent);
        return of(undefined);
      }),
    );
  }

  /** Troca a identidade e o tema na hora (ao carregar e ao salvar em Configurações). */
  aplicar(identidade: IdentidadeDoTenant): void {
    this.dados.set(identidade);
    this.tema.setAccent(identidade.corDestaque);
  }

  /** O logotipo enviado, com `?academia=` no login único (a imagem não leva cabeçalho). */
  logotipo(url: string | null | undefined): string | null {
    return this.academia.logotipo(url);
  }
}

import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { brandPalette, ThemeService, tokens } from '@gymos/ui';
import { catchError, map, type Observable, of, tap } from 'rxjs';

export type IdentidadeDoTenant = Schemas['IdentidadeDoTenantDto'];

/**
 * Identidade da academia do subdomínio (`GET /public/tenant`), carregada antes de qualquer tela.
 * Sem rede, o service worker entrega a última.
 */
@Injectable({ providedIn: 'root' })
export class TenantStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly tema = inject(ThemeService);
  private readonly meta = inject(Meta);
  private readonly dados = signal<IdentidadeDoTenant | null>(null);

  private readonly raiz = inject(DOCUMENT).documentElement;

  readonly identidade = this.dados.asReadonly();

  constructor() {
    // Até a academia responder (ou sem ela), a paleta da cor padrão.
    this.pintar(tokens.accent);
  }

  /** Aplica a cor da academia no tema. Falha (academia não encontrada) mantém o tema padrão. */
  carregar(): Observable<void> {
    return this.api.get('/api/public/tenant').pipe(
      tap((identidade) => this.aplicar(identidade)),
      map(() => undefined),
      catchError(() => of(undefined)),
    );
  }

  /** Marca, variações e neutros derivados da cor da academia (só no app do aluno). */
  private pintar(cor: string): void {
    for (const [variavel, valor] of Object.entries(brandPalette(cor))) {
      this.raiz.style.setProperty(variavel, valor);
    }
  }

  private aplicar(identidade: IdentidadeDoTenant): void {
    this.dados.set(identidade);
    this.tema.setAccent(identidade.corDestaque);
    this.pintar(identidade.corDestaque);
    // Barra do navegador e nome sugerido pelo iPhone ao adicionar à tela de início.
    this.meta.updateTag({ name: 'theme-color', content: this.tema.accent() });
    this.meta.updateTag({ name: 'apple-mobile-web-app-title', content: identidade.nome });
  }
}

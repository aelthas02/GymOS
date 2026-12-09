import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { brandPalette, ThemeService, tokens } from '@gymos/ui';
import { catchError, map, type Observable, of, tap } from 'rxjs';
import { AcademiaAtual } from '../sessao/academia-atual';

export type IdentidadeDoTenant = Schemas['IdentidadeDoTenantDto'];

/**
 * Identidade da academia (`GET /public/tenant`): a do subdomínio ou, no login único, a da sessão
 * (cabeçalho x-gymos-academia). Sem academia (domínio único, antes de entrar), a marca GymOS
 * neutra. Sem rede, o service worker entrega a última.
 */
@Injectable({ providedIn: 'root' })
export class TenantStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly tema = inject(ThemeService);
  private readonly meta = inject(Meta);
  private readonly academia = inject(AcademiaAtual);
  private readonly dados = signal<IdentidadeDoTenant | null>(null);

  private readonly raiz = inject(DOCUMENT).documentElement;

  readonly identidade = this.dados.asReadonly();

  constructor() {
    // Até a academia responder (ou sem ela), a paleta da cor padrão.
    this.pintar(tokens.accent);
  }

  /**
   * Aplica a cor da academia no tema. Academia não encontrada (sem subdomínio e sem sessão) volta à
   * marca neutra; sem rede, mantém o que já estava.
   */
  carregar(): Observable<void> {
    return this.api.get('/api/public/tenant').pipe(
      tap((identidade) => this.aplicar(identidade)),
      map(() => undefined),
      catchError((erro: unknown) => {
        if ((erro as { status?: number }).status === 404) {
          this.neutra();
        }
        return of(undefined);
      }),
    );
  }

  /** A marca GymOS, sem academia: o tema padrão. */
  private neutra(): void {
    this.dados.set(null);
    this.tema.setAccent(tokens.accent);
    this.pintar(tokens.accent);
    this.meta.updateTag({ name: 'theme-color', content: this.tema.accent() });
    this.meta.updateTag({ name: 'apple-mobile-web-app-title', content: 'GymOS' });
  }

  /** Marca, variações e neutros derivados da cor da academia (só no app do aluno). */
  private pintar(cor: string): void {
    for (const [variavel, valor] of Object.entries(brandPalette(cor))) {
      this.raiz.style.setProperty(variavel, valor);
    }
  }

  private aplicar(identidade: IdentidadeDoTenant): void {
    this.dados.set({ ...identidade, logotipoUrl: this.academia.logotipo(identidade.logotipoUrl) });
    this.tema.setAccent(identidade.corDestaque);
    this.pintar(identidade.corDestaque);
    // Barra do navegador e nome sugerido pelo iPhone ao adicionar à tela de início.
    this.meta.updateTag({ name: 'theme-color', content: this.tema.accent() });
    this.meta.updateTag({ name: 'apple-mobile-web-app-title', content: identidade.nome });
  }
}

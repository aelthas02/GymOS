import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CLIENTE_DA_API, URL_BASE_DA_API, type Resposta, type Schemas } from '@gymos/api-contracts';
import {
  catchError,
  finalize,
  map,
  type Observable,
  of,
  shareReplay,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { TenantStore } from '../tenant/tenant.store';
import { AcademiaAtual, type AcademiaDaPessoa, type EscolhaDeAcademia } from './academia-atual';

export type Perfil = Schemas['PerfilDto'];
export type Sessao = Schemas['SessaoDto'];
type Entrada = Schemas['EntradaDto'];

/** O login entrou direto (uma academia) ou pede a escolha (duas ou mais, login único). */
export type ResultadoDaEntrada = 'entrou' | 'escolher';

/** Exigido pela API no refresh e no logout (CSRF); o cookie `gymos_rt_staff` vai junto. */
const CABECALHO_CSRF = { 'x-gymos-csrf': '1' } as const;

/**
 * Sessão do painel: o token de acesso vive só em memória; o refresh fica no cookie httpOnly
 * `gymos_rt_staff` (T12). O perfil vem de `GET /me` e alimenta menu, permissões e módulos.
 */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly http = inject(HttpClient);
  private readonly api = inject(CLIENTE_DA_API);
  private readonly base = inject(URL_BASE_DA_API);
  private readonly router = inject(Router);
  private readonly tenant = inject(TenantStore);
  private readonly academiaAtual = inject(AcademiaAtual);

  private readonly token = signal<string | null>(null);
  private readonly dadosDoPerfil = signal<Perfil | null>(null);
  private renovacao: Observable<string> | null = null;
  /** As opções do login com 2+ academias, até a tela de escolha usar o token. */
  private readonly escolha = signal<EscolhaDeAcademia | null>(null);

  readonly accessToken = this.token.asReadonly();
  readonly escolhaPendente = this.escolha.asReadonly();
  readonly perfil = this.dadosDoPerfil.asReadonly();
  readonly autenticado = computed(() => this.token() !== null && this.dadosDoPerfil() !== null);

  /**
   * Login. Sem academia no endereço vale o login único: com 2+ academias, a API devolve as opções;
   * se a academia lembrada neste aparelho estiver entre elas, entra nela direto.
   */
  entrar(email: string, senha: string): Observable<ResultadoDaEntrada> {
    return this.api.post('/api/auth/staff/login', { email, senha }).pipe(
      switchMap((entrada: Entrada): Observable<ResultadoDaEntrada> => {
        const escolha = entrada.escolha;
        if (!escolha) {
          return this.iniciar(entrada as Sessao).pipe(map(() => 'entrou' as const));
        }
        const lembrada = this.academiaAtual.lembrada();
        if (lembrada && escolha.academias.some((academia) => academia.id === lembrada)) {
          return this.escolher(escolha.token, lembrada).pipe(map(() => 'entrou' as const));
        }
        this.escolha.set(escolha);
        return of('escolher' as const);
      }),
    );
  }

  /** A escolha da tela "Escolha a academia" (token de 5 minutos, uso único). */
  escolher(token: string, academiaId: string): Observable<Perfil> {
    return this.api.post('/api/auth/staff/escolher', { token, academiaId }).pipe(
      tap(() => this.escolha.set(null)),
      switchMap((entrada: Entrada) => this.iniciar(entrada as Sessao)),
    );
  }

  /** As academias em que o mesmo e-mail tem acesso ao painel ("Trocar de academia"). */
  academias(): Observable<{ atualId: string; academias: AcademiaDaPessoa[] }> {
    return this.api.get('/api/auth/staff/academias');
  }

  /** Troca de academia sem sair: a senha é conferida na academia de destino. */
  trocarDeAcademia(academiaId: string, senha: string): Observable<Perfil> {
    return this.api
      .post('/api/auth/staff/trocar-academia', { academiaId, senha })
      .pipe(switchMap((sessao) => this.iniciar(sessao)));
  }

  /** Cria a senha pelo link do convite e já entra no painel. */
  aceitarConvite(token: string, nome: string, senha: string): Observable<Perfil> {
    return this.api
      .post('/api/auth/staff/convites/aceitar', { token, nome, senha })
      .pipe(switchMap((sessao) => this.iniciar(sessao)));
  }

  /**
   * Garante a sessão ao abrir uma rota protegida: sem token (recarregou a página), tenta o refresh
   * do cookie. Falso quando não há sessão a recuperar.
   */
  restaurar(): Observable<boolean> {
    if (this.autenticado()) {
      return of(true);
    }
    return this.renovar().pipe(
      switchMap(() => this.carregarPerfil()),
      map(() => true),
      catchError(() => {
        this.limpar();
        return of(false);
      }),
    );
  }

  /**
   * Troca o refresh por um novo token. Chamadas simultâneas (vários 401 de uma vez) compartilham
   * uma única renovação, porque o refresh é rotativo e o reuso revogaria a sessão.
   */
  renovar(): Observable<string> {
    this.renovacao ??= this.http
      .post<Sessao>(`${this.base}/api/auth/staff/refresh`, null, {
        headers: CABECALHO_CSRF,
        withCredentials: true,
      })
      .pipe(
        tap((sessao) => this.usarAcademia(sessao)),
        map((sessao) => sessao.accessToken),
        tap((token) => this.token.set(token)),
        finalize(() => (this.renovacao = null)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.renovacao;
  }

  /** O refresh falhou: limpa a sessão e leva para a tela de entrada. */
  sessaoExpirada(): Observable<never> {
    this.limpar();
    void this.router.navigateByUrl('/entrar');
    return throwError(() => new Error('Sessão expirada.'));
  }

  sair(): void {
    this.http
      .post(`${this.base}/api/auth/staff/logout`, null, {
        headers: CABECALHO_CSRF,
        withCredentials: true,
      })
      .pipe(catchError(() => of(null)))
      .subscribe(() => {
        this.limpar();
        void this.router.navigateByUrl('/entrar');
      });
  }

  private iniciar(sessao: Sessao): Observable<Perfil> {
    this.usarAcademia(sessao);
    this.token.set(sessao.accessToken);
    return this.carregarPerfil();
  }

  /** A academia da sessão (login único): cabeçalho das chamadas e, se mudou, as cores dela. */
  private usarAcademia(sessao: Sessao): void {
    if (!sessao.academia) {
      return;
    }
    const mudou = this.academiaAtual.academia()?.id !== sessao.academia.id;
    this.academiaAtual.definir(sessao.academia);
    if (mudou) {
      this.tenant.carregar().subscribe();
    }
  }

  private carregarPerfil(): Observable<Perfil> {
    return this.api
      .get('/api/me')
      .pipe(tap((perfil: Resposta<'/api/me', 'get'>) => this.dadosDoPerfil.set(perfil)));
  }

  private limpar(): void {
    this.token.set(null);
    this.dadosDoPerfil.set(null);
    if (this.academiaAtual.academia()) {
      // Sem a academia da sessão, volta a marca do endereço (ou a neutra do GymOS).
      this.academiaAtual.limpar();
      this.tenant.carregar().subscribe();
    }
  }
}

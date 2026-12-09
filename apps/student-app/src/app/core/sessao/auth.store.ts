import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CLIENTE_DA_API, URL_BASE_DA_API, type Schemas } from '@gymos/api-contracts';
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
import { armazenamento } from '../armazenamento';
import { limparDadosDoAluno } from '../offline/dados-locais';
import { PushDoApp } from '../pwa/push';
import { TenantStore } from '../tenant/tenant.store';
import { AcademiaAtual, type AcademiaDaPessoa, type EscolhaDeAcademia } from './academia-atual';
import { CABECALHO_DA_DEMO, ModoDemo } from './modo-demo';

export type Perfil = Schemas['PerfilDto'];
export type Sessao = Schemas['SessaoDto'];
type Entrada = Schemas['EntradaDto'];

/** O login entrou direto (uma academia) ou pede a escolha (duas ou mais, login único). */
export type ResultadoDaEntrada = 'entrou' | 'escolher';

/** O mínimo para abrir o app sem rede: quem é e quais módulos a academia tem. Sem dado pessoal. */
type Lembranca = Pick<Perfil, 'id' | 'modulos'>;

const CHAVE_DA_LEMBRANCA = 'gymos.aluno.sessao';
/** "Sair" sem rede: o cookie só morre no servidor, então a saída é concluída na próxima abertura. */
const CHAVE_DA_SAIDA_PENDENTE = 'gymos.aluno.saida-pendente';

/** Exigido pela API no refresh e no logout (CSRF); o cookie `gymos_rt_aluno` vai junto. */
const CABECALHO_CSRF = { 'x-gymos-csrf': '1' } as const;

/** Só a recusa do servidor encerra a sessão; falta de rede ou erro dele, não. */
export function ehSessaoRecusada(erro: unknown): boolean {
  return erro instanceof HttpErrorResponse && (erro.status === 401 || erro.status === 403);
}

/**
 * Sessão do aluno (o padrão do T14): o token de acesso vive só em memória; o refresh fica no cookie
 * httpOnly `gymos_rt_aluno` (T12). A diferença para o painel é abrir sem rede.
 */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly http = inject(HttpClient);
  private readonly api = inject(CLIENTE_DA_API);
  private readonly base = inject(URL_BASE_DA_API);
  private readonly router = inject(Router);
  private readonly push = inject(PushDoApp);
  private readonly modoDemo = inject(ModoDemo);
  private readonly tenant = inject(TenantStore);
  private readonly academiaAtual = inject(AcademiaAtual);

  private readonly token = signal<string | null>(null);
  private readonly dadosDoPerfil = signal<Perfil | null>(null);
  private readonly lembranca = signal(armazenamento.ler<Lembranca>(CHAVE_DA_LEMBRANCA));
  private renovacao: Observable<string> | null = null;
  /** As opções do login com 2+ academias, até a tela "Escolha a academia" usar o token. */
  private readonly escolha = signal<EscolhaDeAcademia | null>(null);

  readonly accessToken = this.token.asReadonly();
  readonly escolhaPendente = this.escolha.asReadonly();
  readonly perfil = this.dadosDoPerfil.asReadonly();
  readonly autenticado = computed(() => this.token() !== null && this.dadosDoPerfil() !== null);
  readonly alunoId = computed(() => this.dadosDoPerfil()?.id ?? this.lembranca()?.id ?? null);
  readonly modulos = computed(
    () => this.dadosDoPerfil()?.modulos ?? this.lembranca()?.modulos ?? [],
  );

  constructor() {
    // A rede voltou num app aberto sem ela: recupera o token e o perfil.
    const aoReconectar = () => {
      if (this.lembranca() && !this.autenticado()) {
        this.restaurar().subscribe((ativa) => {
          if (!ativa) {
            void this.router.navigateByUrl('/entrar');
          }
        });
      }
    };
    window.addEventListener('online', aoReconectar);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('online', aoReconectar));
  }

  /**
   * Login. Sem academia no endereço vale o login único: com 2+ academias, a API devolve as opções;
   * se a academia lembrada neste aparelho estiver entre elas, entra nela direto.
   */
  entrar(identificador: string, senha: string): Observable<ResultadoDaEntrada> {
    this.sairDaDemo();
    return this.api.post('/api/auth/aluno/login', { identificador, senha }).pipe(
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
    return this.api.post('/api/auth/aluno/escolher', { token, academiaId }).pipe(
      tap(() => this.escolha.set(null)),
      switchMap((entrada: Entrada) => this.iniciar(entrada as Sessao)),
    );
  }

  /** As academias em que o mesmo e-mail ou CPF tem cadastro ("Trocar de academia"). */
  academias(): Observable<{ atualId: string; academias: AcademiaDaPessoa[] }> {
    return this.api.get('/api/auth/aluno/academias');
  }

  /** Troca de academia sem sair: a senha é conferida na academia de destino. */
  trocarDeAcademia(academiaId: string, senha: string): Observable<Perfil> {
    return this.api
      .post('/api/auth/aluno/trocar-academia', { academiaId, senha })
      .pipe(switchMap((sessao) => this.iniciar(sessao)));
  }

  /** Cria a senha com o código da recepção e já entra. */
  primeiroAcesso(identificador: string, codigo: string, senha: string): Observable<Perfil> {
    this.sairDaDemo();
    return this.api
      .post('/api/auth/aluno/primeiro-acesso', { identificador, codigo, senha })
      .pipe(switchMap((sessao) => this.iniciar(sessao)));
  }

  /** Botão "Entrar com conta de teste": entra como o aluno fictício da academia demo. */
  entrarNaDemo(): Observable<Perfil> {
    return this.entrarNaAcademiaDemo('/api/auth/aluno/demo', null);
  }

  /** Link mágico `/demo?token=...`: a API confere a assinatura, a validade e a revogação. */
  entrarPeloLinkDeDemo(token: string): Observable<Perfil> {
    return this.entrarNaAcademiaDemo('/api/auth/aluno/demo/link', { token });
  }

  /**
   * A entrada já vai com o cabeçalho da demo, mas o modo só liga com a sessão aberta: um link
   * recusado deixa o aparelho como estava.
   */
  private entrarNaAcademiaDemo(caminho: string, corpo: object | null): Observable<Perfil> {
    return this.http
      .post<Sessao>(`${this.base}${caminho}`, corpo, {
        headers: CABECALHO_DA_DEMO,
        withCredentials: true,
      })
      .pipe(
        tap(() => {
          this.academiaAtual.limpar();
          this.modoDemo.ligar();
        }),
        switchMap((sessao) => this.iniciar(sessao)),
        tap(() => this.tenant.carregar().subscribe()),
      );
  }

  /** Volta à academia do endereço (identidade e tema) antes de entrar com outra conta. */
  private sairDaDemo(): void {
    if (this.modoDemo.ativo()) {
      this.modoDemo.desligar();
      this.tenant.carregar().subscribe();
    }
  }

  /**
   * Garante a sessão ao abrir uma rota protegida: sem token (reabriu o app), tenta o refresh do
   * cookie. Sem rede, quem já tinha entrado neste aparelho continua dentro.
   */
  restaurar(): Observable<boolean> {
    if (this.autenticado()) {
      return of(true);
    }
    if (armazenamento.ler<boolean>(CHAVE_DA_SAIDA_PENDENTE)) {
      return this.encerrarNoServidor().pipe(map(() => false));
    }
    if (!navigator.onLine && this.lembranca()) {
      return of(true);
    }
    return this.renovar().pipe(
      switchMap(() => this.carregarPerfil()),
      map(() => true),
      catchError((erro: unknown) => {
        if (ehSessaoRecusada(erro)) {
          this.limpar();
          return of(false);
        }
        return of(this.lembranca() !== null);
      }),
    );
  }

  /**
   * Troca o refresh por um novo token. Chamadas simultâneas (vários 401 de uma vez) compartilham
   * uma única renovação, porque o refresh é rotativo e o reuso revogaria a sessão.
   */
  renovar(): Observable<string> {
    this.renovacao ??= this.http
      .post<Sessao>(`${this.base}/api/auth/aluno/refresh`, null, {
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

  /** O servidor recusou o refresh: limpa a sessão e leva para a tela de entrada. */
  sessaoExpirada(): Observable<never> {
    this.limpar();
    void this.push.desinscreverNoNavegador();
    void this.router.navigateByUrl('/entrar');
    return throwError(() => new Error('Sessão expirada.'));
  }

  sair(): void {
    this.push
      .cancelarInscricao()
      .pipe(switchMap(() => this.encerrarNoServidor()))
      .subscribe(() => {
        this.limpar();
        void this.router.navigateByUrl('/entrar');
      });
  }

  private encerrarNoServidor(): Observable<unknown> {
    return this.http
      .post(`${this.base}/api/auth/aluno/logout`, null, {
        headers: CABECALHO_CSRF,
        withCredentials: true,
      })
      .pipe(
        tap(() => armazenamento.apagar(CHAVE_DA_SAIDA_PENDENTE)),
        catchError(() => {
          armazenamento.gravar(CHAVE_DA_SAIDA_PENDENTE, true);
          this.limpar();
          return of(null);
        }),
      );
  }

  private iniciar(sessao: Sessao): Observable<Perfil> {
    armazenamento.apagar(CHAVE_DA_SAIDA_PENDENTE);
    void limparDadosDoAluno();
    this.usarAcademia(sessao);
    this.token.set(sessao.accessToken);
    return this.carregarPerfil();
  }

  /** A academia da sessão (login único): cabeçalho das chamadas e, se mudou, as cores dela. */
  private usarAcademia(sessao: Sessao): void {
    if (!sessao.academia || this.modoDemo.ativo()) {
      return;
    }
    const mudou = this.academiaAtual.academia()?.id !== sessao.academia.id;
    this.academiaAtual.definir(sessao.academia);
    if (mudou) {
      this.tenant.carregar().subscribe();
    }
  }

  private carregarPerfil(): Observable<Perfil> {
    return this.api.get('/api/me').pipe(
      tap((perfil) => {
        const lembranca: Lembranca = { id: perfil.id, modulos: perfil.modulos };
        armazenamento.gravar(CHAVE_DA_LEMBRANCA, lembranca);
        this.lembranca.set(lembranca);
        this.dadosDoPerfil.set(perfil);
      }),
    );
  }

  private limpar(): void {
    this.sairDaDemo();
    if (this.academiaAtual.academia()) {
      // Sem a academia da sessão, volta a marca do endereço (ou a neutra do GymOS).
      this.academiaAtual.limpar();
      this.tenant.carregar().subscribe();
    }
    this.token.set(null);
    this.dadosDoPerfil.set(null);
    this.lembranca.set(null);
    armazenamento.apagar(CHAVE_DA_LEMBRANCA);
    void limparDadosDoAluno();
  }
}

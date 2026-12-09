import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CartoesDeAcademia } from '../../../core/componentes/cartoes-de-academia';
import { AcademiaAtual, type AcademiaDaPessoa } from '../../../core/sessao/academia-atual';
import { AuthStore } from '../../../core/sessao/auth.store';
import { PosLogin } from '../../../core/sessao/pos-login';
import { ESTILOS_DA_ENTRADA } from '../components/estilos-da-entrada';
import { LayoutDeEntrada } from '../components/layout-de-entrada';
import { mensagemDoErro } from '../utils/erro-da-api';

/**
 * "Escolha a academia" (login único): o e-mail tem acesso ao painel em duas ou mais academias.
 * Um clique entra na academia; "Lembrar" guarda só o id dela neste aparelho.
 */
@Component({
  selector: 'app-escolher-academia-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, LayoutDeEntrada, CartoesDeAcademia],
  styles: [
    ESTILOS_DA_ENTRADA,
    `
      p {
        margin: 0;
        color: var(--muted);
        line-height: 1.5;
      }
      .lembrar {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 44px;
        font-size: 14px;
      }
      .lembrar input {
        width: 18px;
        height: 18px;
        accent-color: var(--accent-text);
      }
      .status {
        min-height: 20px;
        color: var(--muted);
        font-size: 14px;
      }
    `,
  ],
  template: `
    <app-layout-de-entrada [heading]="titulo()">
      <p>Você tem acesso a mais de uma academia. Escolha a que quer abrir agora.</p>
      @if (escolha(); as escolha) {
        <app-cartoes-de-academia
          [academias]="escolha.academias"
          [selecionada]="selecionada()"
          [desabilitado]="entrando()"
          (escolhida)="entrar($event)"
        />
        <label class="lembrar">
          <input type="checkbox" [checked]="lembrar()" (change)="lembrar.set(!lembrar())" />
          Lembrar a última academia neste aparelho
        </label>
        <div class="status" role="status">{{ status() }}</div>
      }
      @if (erro()) {
        <div class="entrada__aviso" role="alert">{{ erro() }}</div>
        <a class="entrada__link" routerLink="/entrar">Entrar de novo</a>
      }
    </app-layout-de-entrada>
  `,
})
export class EscolherAcademiaPage {
  private readonly auth = inject(AuthStore);
  private readonly academiaAtual = inject(AcademiaAtual);
  private readonly posLogin = inject(PosLogin);
  private readonly router = inject(Router);

  protected readonly escolha = this.auth.escolhaPendente;
  protected readonly titulo = computed(() => {
    const nome = this.escolha()?.nome;
    return nome ? `Olá, ${nome}` : 'Escolha a academia';
  });
  protected readonly selecionada = signal<string | null>(null);
  protected readonly lembrar = signal(true);
  protected readonly entrando = signal(false);
  protected readonly status = signal('');
  protected readonly erro = signal<string | null>(null);

  constructor() {
    // Sem login recente (recarregou a página ou o token expirou), volta para Entrar.
    if (!this.escolha()) {
      void this.router.navigateByUrl('/entrar');
    }
  }

  protected entrar(academia: AcademiaDaPessoa): void {
    const escolha = this.escolha();
    if (!escolha || this.entrando()) {
      return;
    }
    this.selecionada.set(academia.id);
    this.entrando.set(true);
    this.erro.set(null);
    this.status.set(`Entrando em ${academia.nome}…`);
    this.academiaAtual.lembrar(this.lembrar() ? academia.id : null);
    this.auth.escolher(escolha.token, academia.id).subscribe({
      next: () => this.posLogin.ir(),
      error: (falha: unknown) => {
        this.entrando.set(false);
        this.status.set('');
        this.erro.set(
          mensagemDoErro(falha, { 401: 'A escolha expirou. Entre de novo com a sua senha.' }),
        );
      },
    });
  }
}

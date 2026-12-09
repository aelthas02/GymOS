import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CartoesDeAcademia } from '../../../core/componentes/cartoes-de-academia';
import { mensagemDoErro } from '../../../core/mensagem-da-api';
import { AcademiaAtual, type AcademiaDaPessoa } from '../../../core/sessao/academia-atual';
import { AuthStore } from '../../../core/sessao/auth.store';
import { ESTILOS_DA_ENTRADA } from '../components/estilos-da-entrada';
import { LayoutDeEntrada } from '../components/layout-de-entrada';
import { destinoDepoisDaEntrada } from '../utils/destino';

/**
 * "Escolha a academia" (login único): aparece quando o e-mail ou CPF tem cadastro em duas ou mais
 * academias. Um toque entra na academia; "Lembrar" guarda só o id dela neste aparelho.
 */
@Component({
  selector: 'app-escolher-academia-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, LayoutDeEntrada, CartoesDeAcademia],
  styles: [
    ESTILOS_DA_ENTRADA,
    `
      .lembrar {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 44px;
        font-size: 14px;
      }
      .lembrar input {
        width: 20px;
        height: 20px;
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
    <app-layout-de-entrada
      [heading]="titulo()"
      texto="Você tem cadastro em mais de uma academia. Toque na que quer acessar agora."
    >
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
        <a class="entrada__secundario" routerLink="/entrar">Entrar de novo</a>
      }
    </app-layout-de-entrada>
  `,
})
export class EscolherAcademiaPage {
  private readonly auth = inject(AuthStore);
  private readonly academiaAtual = inject(AcademiaAtual);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);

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
      next: () =>
        void this.router.navigateByUrl(
          destinoDepoisDaEntrada(this.rota.snapshot.queryParamMap.get('voltar')),
        ),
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

import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthStore } from '../../../core/sessao/auth.store';
import { ESTILOS_DA_ENTRADA } from '../components/estilos-da-entrada';
import { LayoutDeEntrada } from '../components/layout-de-entrada';

type Recusa = 'invalido' | 'expirado' | 'revogado' | 'indisponivel' | 'limite' | 'sem-rede';

const TELAS: Readonly<Record<Recusa, { titulo: string; texto: string }>> = {
  invalido: {
    titulo: 'Link inválido',
    texto: 'Este link de demonstração não é válido. Confira se ele foi copiado inteiro.',
  },
  expirado: {
    titulo: 'Link expirado',
    texto: 'Este link de demonstração já passou da validade. Peça um novo a quem enviou.',
  },
  revogado: {
    titulo: 'Link desativado',
    texto: 'Este link de demonstração foi desativado. Peça um novo a quem enviou.',
  },
  indisponivel: {
    titulo: 'Demonstração indisponível',
    texto: 'A demonstração do app não está disponível neste endereço.',
  },
  limite: {
    titulo: 'Muitas tentativas',
    texto: 'Muitas tentativas de entrar na demonstração. Tente de novo em alguns minutos.',
  },
  'sem-rede': {
    titulo: 'Sem conexão',
    texto: 'Não foi possível abrir a demonstração sem internet. Tente de novo quando ela voltar.',
  },
};

function recusaDoErro(erro: unknown): Recusa {
  if (!(erro instanceof HttpErrorResponse)) {
    return 'invalido';
  }
  switch (erro.status) {
    case 0:
      return 'sem-rede';
    case 404:
      return 'indisponivel';
    case 410:
      return (erro.error as { motivo?: unknown } | null)?.motivo === 'revogado'
        ? 'revogado'
        : 'expirado';
    case 429:
      return 'limite';
    default:
      return 'invalido';
  }
}

/**
 * Link mágico da demonstração (`/app/demo?token=...`, D2). Tira o token da barra e do histórico na
 * hora, troca por uma sessão do aluno fictício e vai ao Início. Recusado, mostra o motivo e não mexe
 * na sessão que o aparelho já tinha.
 */
@Component({
  selector: 'app-demo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, LayoutDeEntrada],
  styles: ESTILOS_DA_ENTRADA,
  template: `
    @if (recusa(); as motivo) {
      <app-layout-de-entrada [heading]="telas[motivo].titulo" [texto]="telas[motivo].texto">
        @if (motivo === 'sem-rede' || motivo === 'limite') {
          <button type="button" class="entrada__botao" (click)="entrar()">Tentar de novo</button>
        }
        <a class="entrada__secundario" routerLink="/entrar" replaceUrl>Ir para a entrada</a>
      </app-layout-de-entrada>
    } @else {
      <app-layout-de-entrada
        heading="Abrindo a demonstração"
        texto="Entrando no app como o aluno de demonstração…"
      >
        <div class="entrada__rodape" role="status" aria-live="polite">Só um instante.</div>
      </app-layout-de-entrada>
    }
  `,
})
export class DemoPage implements OnInit {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token');

  protected readonly telas = TELAS;
  protected readonly recusa = signal<Recusa | null>(null);

  ngOnInit(): void {
    // O token é uma credencial: fora da barra de endereço e do histórico antes de qualquer chamada.
    this.location.replaceState('/demo');
    this.entrar();
  }

  protected entrar(): void {
    if (!this.token) {
      this.recusa.set('invalido');
      return;
    }
    this.recusa.set(null);
    this.auth.entrarPeloLinkDeDemo(this.token).subscribe({
      next: () => void this.router.navigateByUrl('/inicio', { replaceUrl: true }),
      error: (erro: unknown) => this.recusa.set(recusaDoErro(erro)),
    });
  }
}

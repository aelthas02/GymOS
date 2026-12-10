import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { CampoDeSenha } from '@gymos/shared-forms';
import { CartoesDeAcademia } from '../../../core/componentes/cartoes-de-academia';
import { Tela } from '../../../core/componentes/tela';
import { mensagemDoErro } from '../../../core/mensagem-da-api';
import { AcademiaAtual, type AcademiaDaPessoa } from '../../../core/sessao/academia-atual';
import { AuthStore } from '../../../core/sessao/auth.store';

/**
 * "Trocar de academia" (Mais): as academias do mesmo e-mail ou CPF. A troca pede a senha de novo,
 * conferida na academia de destino; as cores mudam assim que a sessão nova abre.
 */
@Component({
  selector: 'app-trocar-academia-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, CartoesDeAcademia, Tela, CampoDeSenha],
  styles: `
    form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    label {
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 14px;
      font-weight: var(--font-weight-semibold);
    }
    input {
      height: 52px;
      padding: 0 16px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 16px var(--font);
    }
    .aviso {
      color: var(--badge-late-fg);
      font-size: 14px;
    }
  `,
  template: `
    <app-tela titulo="Trocar de academia" [sino]="false">
      <p class="apagado">Toque na academia que quer acessar. Para trocar, confirme a sua senha.</p>
      @if (academias(); as lista) {
        <app-cartoes-de-academia
          [academias]="lista"
          [atual]="atualId()"
          [selecionada]="alvo()?.id ?? null"
          [desabilitado]="trocando()"
          (escolhida)="escolher($event)"
        />
      } @else if (!erro()) {
        <p class="apagado" role="status">Carregando as suas academias…</p>
      }
      @if (alvo(); as academia) {
        <form class="cartao" novalidate [formGroup]="form" (ngSubmit)="trocar(academia)">
          <label>
            Senha da {{ academia.nome }}
            <input
              appSenha
              type="password"
              autocomplete="current-password"
              formControlName="senha"
            />
          </label>
          <button type="submit" class="botao botao--largo" [disabled]="trocando()">
            Entrar na {{ academia.nome }}
          </button>
        </form>
      }
      @if (erro()) {
        <p class="aviso" role="alert">{{ erro() }}</p>
      }
    </app-tela>
  `,
})
export class TrocarAcademiaPage implements OnInit {
  private readonly auth = inject(AuthStore);
  private readonly academiaAtual = inject(AcademiaAtual);
  private readonly router = inject(Router);

  protected readonly academias = signal<AcademiaDaPessoa[] | null>(null);
  protected readonly atualId = signal<string | null>(null);
  protected readonly alvo = signal<AcademiaDaPessoa | null>(null);
  protected readonly trocando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly senha = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });
  protected readonly form = new FormGroup({ senha: this.senha });

  ngOnInit(): void {
    this.auth.academias().subscribe({
      next: ({ atualId, academias }) => {
        this.atualId.set(atualId);
        this.academias.set(academias);
      },
      error: (falha: unknown) => this.erro.set(mensagemDoErro(falha, {})),
    });
  }

  protected escolher(academia: AcademiaDaPessoa): void {
    this.erro.set(null);
    this.senha.reset();
    this.alvo.set(academia);
  }

  protected trocar(academia: AcademiaDaPessoa): void {
    if (this.senha.invalid || this.trocando()) {
      this.erro.set(this.senha.invalid ? 'Digite a sua senha.' : null);
      return;
    }
    this.trocando.set(true);
    this.erro.set(null);
    this.auth.trocarDeAcademia(academia.id, this.senha.value).subscribe({
      next: () => {
        // Quem marcou "lembrar" passa a entrar direto na academia nova.
        if (this.academiaAtual.lembrada()) {
          this.academiaAtual.lembrar(academia.id);
        }
        void this.router.navigateByUrl('/inicio');
      },
      error: (falha: unknown) => {
        this.trocando.set(false);
        this.erro.set(mensagemDoErro(falha, { 401: 'Senha incorreta para esta academia.' }));
      },
    });
  }
}

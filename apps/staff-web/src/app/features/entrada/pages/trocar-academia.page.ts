import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CampoDeSenha } from '@gymos/shared-forms';
import { Button, PageHeader } from '@gymos/ui';
import { mensagemDoErro } from '../utils/erro-da-api';
import { CartoesDeAcademia } from '../../../core/componentes/cartoes-de-academia';
import { AcademiaAtual, type AcademiaDaPessoa } from '../../../core/sessao/academia-atual';
import { AuthStore } from '../../../core/sessao/auth.store';
import { PosLogin } from '../../../core/sessao/pos-login';

/**
 * "Trocar de academia" (menu do usuário): as academias do mesmo e-mail. A troca pede a senha de
 * novo, conferida na academia de destino; as cores mudam assim que a sessão nova abre.
 */
@Component({
  selector: 'app-trocar-academia-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, CampoDeSenha, Button, PageHeader, CartoesDeAcademia],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 24px;
      max-width: 560px;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    label {
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 14px;
      font-weight: var(--font-weight-semibold);
    }
    input {
      height: 44px;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 15px var(--font);
    }
    p {
      margin: 0;
      color: var(--muted);
    }
    .aviso {
      color: var(--state-error-fg);
    }
  `,
  template: `
    <ui-page-header
      heading="Trocar de academia"
      subtitle="Escolha a academia e confirme a sua senha dela. Você não precisa sair."
    />
    @if (academias(); as lista) {
      <app-cartoes-de-academia
        [academias]="lista"
        [atual]="atualId()"
        [selecionada]="alvo()?.id ?? null"
        [desabilitado]="trocando()"
        (escolhida)="escolher($event)"
      />
    } @else if (!erro()) {
      <p role="status">Carregando as suas academias…</p>
    }
    @if (alvo(); as academia) {
      <form novalidate [formGroup]="form" (ngSubmit)="trocar(academia)">
        <label>
          Senha na {{ academia.nome }}
          <input appSenha type="password" autocomplete="current-password" formControlName="senha" />
        </label>
        <ui-button type="submit" variant="accent" [loading]="trocando()">
          Entrar na {{ academia.nome }}
        </ui-button>
      </form>
    }
    @if (erro()) {
      <p class="aviso" role="alert">{{ erro() }}</p>
    }
  `,
})
export class TrocarAcademiaPage implements OnInit {
  private readonly auth = inject(AuthStore);
  private readonly academiaAtual = inject(AcademiaAtual);
  private readonly posLogin = inject(PosLogin);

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
      error: (falha: unknown) => this.erro.set(mensagemDoErro(falha)),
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
        if (this.academiaAtual.lembrada()) {
          this.academiaAtual.lembrar(academia.id);
        }
        this.posLogin.ir();
      },
      error: (falha: unknown) => {
        this.trocando.set(false);
        this.erro.set(mensagemDoErro(falha, { 401: 'Senha incorreta para esta academia.' }));
      },
    });
  }
}

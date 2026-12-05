import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { FeatureFlag } from '@gymos/shared-forms';
import type { ConfiguracaoDeTutorial } from '@gymos/ui';
import { Tela } from '../../../core/componentes/tela';
import { RestaurarDemo } from '../../../core/demo/restaurar-demo';
import { criarRecurso } from '../../../core/recurso';
import { ModoDemo } from '../../../core/sessao/modo-demo';
import { AuthStore } from '../../../core/sessao/auth.store';
import { nomeDoPlano } from '../../plano/data-access/plano.store';

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'aluno', numero: 1, texto: 'Você e o seu plano' },
    { alvo: 'telas', numero: 2, texto: 'As outras telas do app' },
    { alvo: 'sair', numero: 3, texto: 'Sai da conta neste aparelho' },
  ],
};

@Component({
  selector: 'app-mais-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FeatureFlag, Tela, RestaurarDemo],
  styles: `
    .perfil {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .inicial {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: var(--accent);
      color: var(--accent-contrast);
      font-size: 22px;
      font-weight: var(--font-weight-bold);
    }
    nav {
      overflow: hidden;
      padding: 0;
    }
    nav a {
      display: flex;
      justify-content: space-between;
      align-items: center;
      min-height: 52px;
      padding: 0 16px;
      color: var(--ink);
      font-size: 15px;
      font-weight: var(--font-weight-semibold);
      text-decoration: none;
    }
    nav a ~ a {
      min-height: 53px;
      border-top: 1px solid var(--divider);
    }
    nav a span:last-child {
      color: var(--muted);
    }
  `,
  template: `
    <app-tela [tutorial]="tutorial" titulo="Mais">
      @if (perfil(); as perfil) {
        <section class="cartao" aria-label="Aluno" data-tutorial="aluno">
          <div class="perfil">
            <span class="inicial" aria-hidden="true">{{ perfil.inicial }}</span>
            <div>
              <div class="destaque">{{ perfil.nome }}</div>
              <div class="apagado">{{ perfil.detalhe }}</div>
            </div>
          </div>
        </section>
      }
      <nav class="cartao" aria-label="Outras telas" data-tutorial="telas">
        <a routerLink="/plano"><span>Meu plano</span><span aria-hidden="true">›</span></a>
        <a routerLink="/desempenho"><span>Desempenho</span><span aria-hidden="true">›</span></a>
        <a *appFeatureFlag="'saude'" routerLink="/saude">
          <span>Saúde</span><span aria-hidden="true">›</span>
        </a>
        <a routerLink="/avisos"><span>Avisos</span><span aria-hidden="true">›</span></a>
        <a *appFeatureFlag="'saude'" routerLink="/personal">
          <span>Personal trainer</span><span aria-hidden="true">›</span>
        </a>
        <a routerLink="/meus-dados"><span>Meus dados</span><span aria-hidden="true">›</span></a>
        <a routerLink="/ajuda"><span>Ajuda</span><span aria-hidden="true">›</span></a>
      </nav>
      @if (modoDemo.ativo()) {
        <app-restaurar-demo />
      }
      <button
        type="button"
        class="botao botao--largo"
        data-tutorial="sair"
        [disabled]="saindo()"
        (click)="sair()"
      >
        Sair
      </button>
    </app-tela>
  `,
})
export class MaisPage implements OnInit {
  protected readonly tutorial = TUTORIAL;
  private readonly auth = inject(AuthStore);
  protected readonly modoDemo = inject(ModoDemo);
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly saindo = signal(false);
  /** O cartão do aluno é um extra: sem ele (sem rede), os links e o "Sair" continuam. */
  private readonly recurso = criarRecurso(() => this.api.get('/api/app/contrato'));

  protected readonly perfil = computed(() => {
    const dados = this.recurso.dados();
    if (!dados) {
      return null;
    }
    const desde = `aluno desde ${dados.alunoDesde.slice(0, 4)}`;
    return {
      nome: dados.nome,
      inicial: dados.nome.charAt(0).toLocaleUpperCase('pt-BR'),
      detalhe: dados.plano ? `${nomeDoPlano(dados.plano.nome)}, ${desde}` : `A${desde.slice(1)}`,
    };
  });

  ngOnInit(): void {
    void this.recurso.carregar();
  }

  protected sair(): void {
    this.saindo.set(true);
    this.auth.sair();
  }
}

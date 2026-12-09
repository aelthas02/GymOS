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
import { type ConfiguracaoDeTutorial, Icon } from '@gymos/ui';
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
  imports: [RouterLink, FeatureFlag, Icon, Tela, RestaurarDemo],
  styles: `
    .perfil {
      display: flex;
      align-items: center;
      gap: 12px;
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
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .grupo {
      margin: 4px 0 0;
      padding-left: 4px;
    }
    .menu {
      overflow: hidden;
      padding: 0;
    }
    .menu a {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 52px;
      padding: 0 16px;
      color: var(--ink);
      font-size: 16px;
      font-weight: var(--font-weight-semibold);
      text-decoration: none;
    }
    .menu a ~ a {
      border-top: 1px solid var(--divider);
    }
    .menu a span {
      flex: 1;
    }
    .menu a .seta {
      flex: none;
      color: var(--muted);
      font-size: 20px;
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
      <nav aria-label="Outras telas" data-tutorial="telas">
        <div class="rotulo grupo">Minha conta</div>
        <div class="cartao menu">
          <a routerLink="/plano">
            <ui-icon name="cartao" /><span>Meu plano</span>
            <span class="seta" aria-hidden="true">›</span>
          </a>
          <a routerLink="/meus-dados">
            <ui-icon name="user" /><span>Meus dados</span>
            <span class="seta" aria-hidden="true">›</span>
          </a>
          <a routerLink="/avisos">
            <ui-icon name="sino" /><span>Avisos</span>
            <span class="seta" aria-hidden="true">›</span>
          </a>
        </div>
        <div class="rotulo grupo">Treino e saúde</div>
        <div class="cartao menu">
          <a routerLink="/desempenho">
            <ui-icon name="grafico" /><span>Desempenho</span>
            <span class="seta" aria-hidden="true">›</span>
          </a>
          <a *appFeatureFlag="'saude'" routerLink="/saude">
            <ui-icon name="coracao" /><span>Saúde</span>
            <span class="seta" aria-hidden="true">›</span>
          </a>
          <a *appFeatureFlag="'saude'" routerLink="/personal">
            <ui-icon name="dumbbell" /><span>Personal trainer</span>
            <span class="seta" aria-hidden="true">›</span>
          </a>
        </div>
        @if (temOutrasAcademias()) {
          <div class="cartao menu">
            <a routerLink="/trocar-academia">
              <ui-icon name="home" /><span>Trocar de academia</span>
              <span class="seta" aria-hidden="true">›</span>
            </a>
          </div>
        }
        <div class="cartao menu">
          <a routerLink="/ajuda">
            <ui-icon name="help" /><span>Ajuda</span>
            <span class="seta" aria-hidden="true">›</span>
          </a>
        </div>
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

  /** Login único: "Trocar de academia" só aparece com cadastro em 2+ academias (nunca na demo). */
  protected readonly temOutrasAcademias = signal(false);

  ngOnInit(): void {
    void this.recurso.carregar();
    if (!this.modoDemo.ativo()) {
      this.auth.academias().subscribe({
        next: ({ academias }) => this.temOutrasAcademias.set(academias.length > 1),
        error: () => this.temOutrasAcademias.set(false),
      });
    }
  }

  protected sair(): void {
    this.saindo.set(true);
    this.auth.sair();
  }
}

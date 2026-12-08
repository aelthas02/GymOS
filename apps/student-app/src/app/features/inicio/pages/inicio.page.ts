import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type ConfiguracaoDeTutorial, EmptyState, Icon, Sparkline, WeekDots } from '@gymos/ui';
import { MarcaDaAcademia } from '../../../core/componentes/marca-da-academia';
import { AoAparecer } from '../../../core/animacoes/ao-aparecer';
import { Tela } from '../../../core/componentes/tela';
import { TenantStore } from '../../../core/tenant/tenant.store';
import { QrDeCheckin } from '../components/qr-de-checkin';
import { InicioStore } from '../data-access/inicio.store';

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'checkin', numero: 1, texto: 'Toque aqui para entrar na academia' },
    { alvo: 'treino', numero: 2, texto: 'Seu treino de hoje' },
    { alvo: 'aula', numero: 3, texto: 'A próxima aula reservada' },
    { alvo: 'desempenho', numero: 4, texto: 'Treinos do mês e índice' },
    { alvo: 'plano', numero: 5, texto: 'Renove antes de vencer' },
  ],
};

@Component({
  selector: 'app-inicio-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    Icon,
    Sparkline,
    WeekDots,
    EmptyState,
    Tela,
    QrDeCheckin,
    MarcaDaAcademia,
    AoAparecer,
  ],
  providers: [InicioStore],
  styles: `
    .checkin {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 16px;
      border: 0;
      border-radius: var(--radius-card);
      background: var(--accent);
      color: var(--accent-contrast);
      font-family: var(--font);
      text-align: left;
      cursor: pointer;
    }
    .checkin span {
      display: block;
    }
    .checkin .rotulo {
      color: inherit;
    }
    .checkin__titulo {
      margin-top: 4px;
      font-size: 20px;
      line-height: 24px;
      font-weight: var(--font-weight-bold);
    }
    .checkin__texto {
      margin-top: 4px;
      font-size: 14px;
    }
    .checkin .checkin__icone {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 64px;
      height: 64px;
      border-radius: var(--radius-control);
      background: var(--accent-strong);
      color: var(--on-accent-strong);
    }
    .treino,
    .aula .destaque {
      margin-top: 4px;
    }
    .ver-tudo {
      display: flex;
      align-items: center;
      min-height: 44px;
      color: var(--ink);
      font-size: 14px;
      font-weight: var(--font-weight-bold);
      text-decoration: underline;
    }
    .desempenho {
      padding-top: 4px;
    }
    .colunas {
      display: flex;
      gap: 16px;
      align-items: flex-end;
    }
    .colunas > div {
      flex: 1;
      min-width: 0;
    }
    .numero {
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .numero b {
      font-size: 32px;
      line-height: 40px;
    }
    .trilho {
      height: 8px;
      border-radius: 4px;
      background: var(--divider);
    }
    .trilho div {
      height: 8px;
      border-radius: 4px;
      background: var(--accent-graphic);
    }
    ui-sparkline {
      display: block;
    }
    .colunas > .indice {
      flex: 1;
      min-width: 0;
      color: inherit;
      text-decoration: none;
    }
    ui-week-dots {
      display: block;
      margin-top: 12px;
    }
    .aviso {
      display: flex;
      gap: 12px;
      align-items: center;
      padding: 12px 16px;
      border: 1px solid var(--state-warn-border);
      border-radius: var(--radius-card);
      background: var(--badge-soon-bg);
      color: var(--state-warn-fg);
      font-size: 14px;
      line-height: 20px;
    }
    .aviso div {
      flex: 1;
      min-width: 0;
    }
  `,
  template: `
    <app-tela
      [tutorial]="tutorial"
      [titulo]="store.primeiroNome() ? 'Olá, ' + store.primeiroNome() : 'Olá'"
      [sobretitulo]="tenant.identidade()?.nome"
      [sino]="true"
      [estado]="store.recurso.estado()"
      (tentar)="store.recurso.carregar()"
    >
      <app-marca marca />
      <button type="button" class="checkin" data-tutorial="checkin" (click)="mostrandoQr.set(true)">
        <span>
          <span class="rotulo">Check-in</span>
          <span class="checkin__titulo">Toque para entrar</span>
          <span class="checkin__texto">Catraca por QR ou rosto</span>
        </span>
        <span class="checkin__icone"><ui-icon name="checkin" [size]="34" /></span>
      </button>

      @if (store.treinoDeHoje(); as treino) {
        <section class="cartao" aria-label="Treino de hoje" data-tutorial="treino">
          <div class="rotulo">Treino de hoje</div>
          <div class="linha treino">
            <div>
              <div class="destaque">{{ treino.foco }}</div>
              <div class="apagado">{{ treino.resumo }}</div>
            </div>
            <a class="botao botao--escuro" routerLink="/treino">Começar</a>
          </div>
        </section>
      } @else {
        <section class="cartao">
          <ui-empty-state
            heading="Nenhum treino por enquanto"
            description="Quando o professor liberar a sua ficha, ela aparece aqui."
          />
        </section>
      }

      @if (store.proximaAula(); as aula) {
        <section class="cartao aula" aria-label="Próxima aula" data-tutorial="aula">
          <div class="linha">
            <div>
              <div class="rotulo">Próxima aula</div>
              <div class="destaque">{{ aula.titulo }}</div>
              <div class="apagado">{{ aula.detalhe }}</div>
            </div>
            <span class="selo">{{ aula.selo }}</span>
          </div>
        </section>
      }

      @if (store.desempenho(); as desempenho) {
        <section class="cartao desempenho" aria-label="Meu desempenho" data-tutorial="desempenho">
          <div class="linha">
            <div class="rotulo">Meu desempenho</div>
            <a class="ver-tudo" routerLink="/desempenho">Ver tudo</a>
          </div>
          <div class="colunas">
            <div>
              <div class="numero">
                <b appAoAparecer="contar">{{ desempenho.feitos }}</b>
                <span class="apagado">
                  @if (desempenho.meta) {
                    de {{ desempenho.meta }} treinos
                  } @else {
                    treinos no mês
                  }
                </span>
              </div>
              <div class="trilho" aria-hidden="true">
                <div appAoAparecer="crescer" [style.width.%]="desempenho.percentual"></div>
              </div>
            </div>
            <a class="indice" routerLink="/desempenho">
              <span class="numero">
                <b appAoAparecer="contar">{{ desempenho.indice.atual }}</b>
                <span class="apagado">índice</span>
              </span>
              <ui-sparkline
                appAoAparecer="desenhar"
                [valores]="desempenho.indice.valores"
                [bordaABorda]="true"
                resumo="Índice de desempenho por semana"
              />
            </a>
          </div>
          <ui-week-dots appAoAparecer="pontos" [ativos]="desempenho.semana" />
        </section>
      }

      @if (store.avisoDoPlano(); as aviso) {
        <section class="aviso" aria-label="Aviso do plano" data-tutorial="plano">
          <ui-icon name="alert" [size]="24" />
          <div>
            <b>{{ aviso }}</b> Renove em Mais, Meu plano.
          </div>
          <a class="botao botao--escuro" routerLink="/plano">Renovar</a>
        </section>
      }
    </app-tela>

    @if (mostrandoQr()) {
      <app-qr-de-checkin (fechar)="mostrandoQr.set(false)" />
    }
  `,
})
export class InicioPage implements OnInit {
  protected readonly tutorial = TUTORIAL;
  protected readonly store = inject(InicioStore);
  protected readonly tenant = inject(TenantStore);
  protected readonly mostrandoQr = signal(false);

  ngOnInit(): void {
    void this.store.recurso.carregar();
  }
}

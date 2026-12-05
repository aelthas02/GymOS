import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type ConfiguracaoDeTutorial, EmptyState, Icon, Sparkline, WeekDots } from '@gymos/ui';
import { Tela } from '../../../core/componentes/tela';
import { TenantStore } from '../../../core/tenant/tenant.store';
import { QrDeCheckin } from '../components/qr-de-checkin';
import { InicioStore } from '../data-access/inicio.store';

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'checkin', numero: 1, texto: 'Toque aqui para entrar na academia' },
    { alvo: 'treino', numero: 2, texto: 'Seu treino de hoje' },
    { alvo: 'aula', numero: 3, texto: 'A próxima aula reservada' },
    { alvo: 'desempenho', numero: 4, texto: 'Treinos do mês e carga' },
    { alvo: 'plano', numero: 5, texto: 'Renove antes de vencer' },
  ],
};

@Component({
  selector: 'app-inicio-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, Sparkline, WeekDots, EmptyState, Tela, QrDeCheckin],
  providers: [InicioStore],
  styles: `
    .checkin {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 18px;
      border: 0;
      border-radius: 22px;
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
      font-weight: var(--font-weight-bold);
    }
    .checkin__texto {
      margin-top: 4px;
      font-size: 13px;
    }
    .checkin .checkin__icone {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 64px;
      height: 64px;
      border-radius: 16px;
      background: var(--ink);
      color: var(--on-ink);
    }
    .treino {
      margin-top: 6px;
    }
    .aula .destaque {
      margin-top: 6px;
    }
    .selo {
      padding: 6px 12px;
      border-radius: 20px;
      background: var(--accent);
      color: var(--accent-contrast);
      font-size: 12px;
      font-weight: var(--font-weight-bold);
    }
    .ver-tudo {
      color: var(--ink);
      font-size: 13px;
      font-weight: var(--font-weight-bold);
      text-decoration: underline;
    }
    .colunas {
      display: flex;
      gap: 16px;
      align-items: center;
      margin-top: 8px;
    }
    .colunas > div {
      flex: 1;
      min-width: 0;
    }
    .numero {
      display: flex;
      align-items: baseline;
      gap: 6px;
    }
    .numero b {
      font-size: 34px;
      line-height: 1.1;
    }
    .trilho {
      height: 8px;
      margin-top: 6px;
      border-radius: 4px;
      background: var(--divider);
    }
    .trilho div {
      height: 8px;
      border-radius: 4px;
      background: var(--accent);
    }
    ui-sparkline {
      display: block;
      padding-bottom: 4px;
    }
    .carga {
      margin-bottom: 2px;
      font-size: 12px;
      color: var(--muted);
    }
    .carga b {
      color: var(--badge-ok-fg);
    }
    ui-week-dots {
      display: block;
      margin-top: 10px;
    }
    .aviso {
      display: flex;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      padding: 14px 16px;
      border: 1px solid var(--aviso-plano-border);
      border-radius: 20px;
      background: var(--aviso-plano-bg);
      font-size: 13px;
      line-height: 1.4;
    }
    .aviso .botao {
      min-height: 40px;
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
        <section class="cartao" aria-label="Meu desempenho" data-tutorial="desempenho">
          <div class="linha">
            <div class="rotulo">Meu desempenho</div>
            <a class="ver-tudo" routerLink="/desempenho">Ver tudo</a>
          </div>
          <div class="colunas">
            <div>
              <div class="numero">
                <b>{{ desempenho.feitos }}</b>
                <span class="apagado">
                  @if (desempenho.meta) {
                    de {{ desempenho.meta }} treinos
                  } @else {
                    treinos no mês
                  }
                </span>
              </div>
              <div class="trilho" aria-hidden="true">
                <div [style.width.%]="desempenho.percentual"></div>
              </div>
            </div>
            @if (desempenho.carga; as carga) {
              <div>
                <div class="carga">
                  {{ carga.exercicio }} <b>{{ carga.variacao }}</b>
                </div>
                <ui-sparkline
                  [valores]="carga.valores"
                  [bordaABorda]="true"
                  resumo="Evolução de carga"
                />
              </div>
            }
          </div>
          <ui-week-dots [ativos]="desempenho.semana" />
        </section>
      }

      @if (store.avisoDoPlano(); as aviso) {
        <section class="aviso" aria-label="Aviso do plano" data-tutorial="plano">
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

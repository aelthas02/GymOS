import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Button, Card } from '@gymos/ui';
import { InstalacaoDoApp } from '../pwa/instalacao';
import { PushDoApp } from '../pwa/push';
import { AuthStore } from '../sessao/auth.store';

/** Um convite por vez, depois da entrada: primeiro os avisos, depois a instalação. */
@Component({
  selector: 'app-convites',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Card],
  styles: `
    :host:empty {
      display: none;
    }
    .corpo {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    b {
      font-size: 15px;
    }
    p {
      margin: 0;
      color: var(--muted);
      font-size: 13px;
      line-height: 1.5;
    }
    .acoes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
  template: `
    @switch (convite()) {
      @case ('push') {
        <ui-card>
          <div class="corpo">
            <b>Quer receber os avisos da academia?</b>
            <p>
              Avisamos no celular sobre treino, aulas, reservas e o seu plano. Dá para desligar
              depois.
            </p>
            @if (falhou()) {
              <p role="alert">Não foi possível ativar agora. Tente de novo mais tarde.</p>
            }
            <div class="acoes">
              <ui-button variant="accent" size="lg" [loading]="ativando()" (click)="ativar()">
                Ativar avisos
              </ui-button>
              <ui-button variant="outline" size="lg" (click)="push.dispensar()">
                Agora não
              </ui-button>
            </div>
          </div>
        </ui-card>
      }
      @case ('nativo') {
        <ui-card>
          <div class="corpo">
            <b>Instale o app no celular</b>
            <p>Ele abre pela tela inicial, em tela cheia, e funciona com a internet fraca.</p>
            <div class="acoes">
              <ui-button variant="accent" size="lg" (click)="instalacao.instalar()">
                Instalar
              </ui-button>
              <ui-button variant="outline" size="lg" (click)="instalacao.dispensar()">
                Agora não
              </ui-button>
            </div>
          </div>
        </ui-card>
      }
      @case ('ios') {
        <ui-card>
          <div class="corpo">
            <b>Instale o app no iPhone</b>
            <p>
              No Safari, toque em <strong>Compartilhar</strong> e depois em
              <strong>Adicionar à Tela de Início</strong>.
            </p>
            <div class="acoes">
              <ui-button variant="outline" size="lg" (click)="instalacao.dispensar()">
                Entendi
              </ui-button>
            </div>
          </div>
        </ui-card>
      }
    }
  `,
})
export class Convites {
  protected readonly push = inject(PushDoApp);
  protected readonly instalacao = inject(InstalacaoDoApp);
  private readonly auth = inject(AuthStore);

  protected readonly ativando = signal(false);
  protected readonly falhou = signal(false);

  protected readonly convite = computed(() => {
    // Só com sessão no servidor: inscrever o push precisa do token.
    if (this.auth.autenticado() && this.push.deveConvidar()) {
      return 'push';
    }
    return this.instalacao.modo();
  });

  protected async ativar(): Promise<void> {
    this.ativando.set(true);
    const resultado = await this.push.ativar();
    this.ativando.set(false);
    this.falhou.set(resultado === 'falhou');
  }
}

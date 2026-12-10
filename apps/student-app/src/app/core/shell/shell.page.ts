import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FEATURE_FLAGS } from '@gymos/shared-forms';
import { BottomTabBar } from '@gymos/ui';
import { ContadorDeAvisos } from '../avisos/contador-de-avisos';
import { Convites } from '../componentes/convites';
import { FaixaDaDemo } from '../demo/faixa-da-demo';
import { ModoDemo } from '../sessao/modo-demo';
import { FilaDeExecucoes } from '../offline/fila-de-execucoes';
import { PushDoApp } from '../pwa/push';
import { AuthStore } from '../sessao/auth.store';
import { ABAS } from './abas';
import { Historico } from './historico';

/** Moldura do app logado: a tela da rota em cima e a barra de abas embaixo. */
@Component({
  selector: 'app-shell-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, BottomTabBar, Convites, FaixaDaDemo],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
    }
    main {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding-top: var(--safe-top);
    }
    /* A faixa da demo já afasta o conteúdo do entalhe. */
    app-faixa-da-demo + main {
      --safe-top: 0px;
    }
    .coluna {
      width: 100%;
      max-width: 640px;
      margin: 0 auto;
    }
    app-convites {
      display: block;
      padding: 16px 16px 0;
    }
  `,
  template: `
    @if (modoDemo.ativo()) {
      <app-faixa-da-demo />
    }
    <main>
      <div class="coluna">
        <app-convites />
        <router-outlet />
      </div>
    </main>
    <ui-bottom-tab-bar [tabs]="abas()" />
  `,
})
export class ShellPage {
  private readonly flags = inject(FEATURE_FLAGS);
  protected readonly modoDemo = inject(ModoDemo);

  protected readonly abas = computed(() =>
    ABAS.filter((aba) => !aba.modulo || this.flags.ativa(aba.modulo)),
  );

  constructor() {
    // Injetado aqui para acompanhar as telas desde a primeira do app logado.
    inject(Historico).recomecar();
    const auth = inject(AuthStore);
    const push = inject(PushDoApp);
    const fila = inject(FilaDeExecucoes);
    const avisos = inject(ContadorDeAvisos);
    avisos.acompanhar(inject(DestroyRef));
    // Com sessão no servidor (na entrada ou quando a rede volta): reenvia a inscrição do push e as
    // execuções feitas sem rede; e atualiza o selo do sino.
    effect(() => {
      if (auth.autenticado()) {
        void push.sincronizar();
        void fila.sincronizar();
        void avisos.atualizar();
      }
    });
  }
}

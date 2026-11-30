import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Badge, Button, Modal, Skeleton } from '@gymos/ui';
import type { SessaoAberta } from '../models/personal';
import { ESTILOS_DAS_JANELAS } from '../utils/estilos';
import { quandoDaSessao, SITUACAO_DA_SESSAO, sessoesRestantes } from '../utils/personal';

/** "Abrir" (tela sem referência): a sessão, o pacote e o que dá para fazer com ela. */
@Component({
  selector: 'app-janela-da-sessao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge, Button, Modal, Skeleton],
  styles: ESTILOS_DAS_JANELAS,
  template: `
    <ui-modal [heading]="titulo()" [open]="aberta()" (openChange)="aoMudar($event)">
      @if (sessao(); as atual) {
        <dl>
          <dt>Quando</dt>
          <dd>{{ quando() }} ({{ atual.duracaoMinutos }} min)</dd>
          <dt>Professor</dt>
          <dd>{{ atual.professorNome }}</dd>
          <dt>Situação</dt>
          <dd>
            <ui-badge [variant]="situacao().tom">{{ situacao().texto }}</ui-badge>
          </dd>
          <dt>Pacote</dt>
          <dd>
            {{ atual.pacoteSessoes }} sessões, {{ restantes() }}
            <span class="nota">Vale até {{ validade() }}</span>
          </dd>
        </dl>
        @if (cancelando()) {
          <p class="nota">Cancelar pela equipe devolve a sessão ao pacote.</p>
        }
      } @else if (!erro()) {
        <div aria-busy="true"><ui-skeleton height="160px" /></div>
      }
      @if (erro()) {
        <p class="erro" role="alert">{{ erro() }}</p>
      }

      @if (acoes().voltar) {
        <ui-button footer variant="outline" (click)="cancelando.set(false)">Voltar</ui-button>
      }
      @if (acoes().desistir) {
        <ui-button footer variant="danger" [loading]="ocupado()" (click)="cancelar.emit()">
          Confirmar cancelamento
        </ui-button>
      }
      @if (acoes().cancelar) {
        <ui-button footer variant="outline" (click)="cancelando.set(true)">
          Cancelar sessão
        </ui-button>
      }
      @if (acoes().confirmar) {
        <ui-button footer variant="outline" [loading]="ocupado()" (click)="confirmar.emit()">
          Confirmar
        </ui-button>
      }
      @if (acoes().presenca) {
        <ui-button footer variant="accent" [loading]="ocupado()" (click)="presenca.emit()">
          Registrar presença
        </ui-button>
      }
    </ui-modal>
  `,
})
export class JanelaDaSessao {
  readonly aberta = input(false);
  readonly sessao = input<SessaoAberta | null>(null);
  readonly hoje = input('');
  readonly podeEditar = input(false);
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);

  readonly confirmar = output<void>();
  readonly presenca = output<void>();
  readonly cancelar = output<void>();
  readonly fechar = output<void>();

  protected readonly cancelando = signal(false);

  /** Os botões do rodapé: um por bloco, para o modal os projetar no lugar certo. */
  protected readonly acoes = computed(() => {
    const atual = this.sessao();
    const cancelando = atual !== null && this.cancelando();
    const livre = atual !== null && !this.cancelando() && this.podeEditar();
    return {
      voltar: cancelando,
      desistir: cancelando,
      cancelar: livre && atual.podeCancelar,
      confirmar: livre && atual.podeConfirmar,
      presenca: livre && atual.podeRegistrarPresenca,
    };
  });

  protected readonly titulo = computed(() => this.sessao()?.alunoNome ?? 'Sessão');
  protected readonly quando = computed(() => {
    const atual = this.sessao();
    return atual ? quandoDaSessao(atual, this.hoje()) : '';
  });
  protected readonly situacao = computed(
    () => SITUACAO_DA_SESSAO[this.sessao()?.situacao ?? 'confirmada'],
  );
  protected readonly restantes = computed(() =>
    sessoesRestantes(this.sessao()?.pacoteRestantes ?? 0),
  );
  protected readonly validade = computed(() =>
    (this.sessao()?.pacoteVenceEm ?? '').split('-').reverse().join('/'),
  );

  constructor() {
    // Outra sessão, ou a mesma depois de uma mudança, volta ao resumo.
    effect(() => {
      this.sessao();
      this.aberta();
      untracked(() => this.cancelando.set(false));
    });
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }
}

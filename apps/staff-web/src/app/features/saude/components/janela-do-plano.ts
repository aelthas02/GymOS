import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { Button, Modal, Skeleton } from '@gymos/ui';
import type { PlanoAberto } from '../models/nutricao';
import { ESTILOS_DAS_JANELAS } from '../utils/estilos';

/** O plano alimentar aberto. A leitura já foi para o log de acesso da API. */
@Component({
  selector: 'app-janela-do-plano',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Modal, Skeleton],
  styles: [
    ESTILOS_DAS_JANELAS,
    `
      .orientacoes {
        white-space: pre-wrap;
      }
    `,
  ],
  template: `
    <ui-modal [heading]="titulo()" [open]="aberta()" (openChange)="aoMudar($event)">
      @if (plano(); as atual) {
        <dl>
          <dt>Objetivo</dt>
          <dd>{{ atual.objetivo }}</dd>
          <dt>Calorias</dt>
          <dd>{{ calorias() }}</dd>
          <dt>Situação</dt>
          <dd>{{ atual.situacao === 'revisar' ? 'Revisar' : 'Ativo' }}</dd>
          <dt>Nutricionista</dt>
          <dd>{{ atual.profissionalNome }}</dd>
          <dt>No app do aluno</dt>
          <dd>{{ envio() }}</dd>
          <dt>Orientações</dt>
          <dd class="orientacoes">{{ atual.orientacoes ?? 'Nenhuma' }}</dd>
        </dl>
        <p class="nota">Dado de saúde: esta leitura fica registrada no log de acesso.</p>
      } @else if (!erro()) {
        <div aria-busy="true"><ui-skeleton height="200px" /></div>
      }
      @if (erro()) {
        <p class="erro" role="alert">{{ erro() }}</p>
      }
      <ng-container footer>
        @if (plano(); as atual) {
          @if (podeEditar()) {
            <ui-button variant="outline" [loading]="ocupado()" (click)="alternar()">
              {{ atual.situacao === 'revisar' ? 'Marcar como ativo' : 'Marcar para revisão' }}
            </ui-button>
            <ui-button variant="accent" [loading]="ocupado()" (click)="enviar.emit()">
              {{ atual.enviadoEm ? 'Enviar de novo ao app' : 'Enviar ao app' }}
            </ui-button>
          }
        }
      </ng-container>
    </ui-modal>
  `,
})
export class JanelaDoPlano {
  readonly aberta = input(false);
  readonly plano = input<PlanoAberto | null>(null);
  readonly podeEditar = input(false);
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);

  readonly definirSituacao = output<'ativo' | 'revisar'>();
  readonly enviar = output<void>();
  readonly fechar = output<void>();

  protected readonly titulo = computed(() => this.plano()?.alunoNome ?? 'Plano alimentar');
  protected readonly calorias = computed(
    () => `${(this.plano()?.kcal ?? 0).toLocaleString('pt-BR')} kcal por dia`,
  );
  protected readonly envio = computed(() => {
    const enviado = this.plano()?.enviadoEm;
    return enviado ? `Enviado em ${formatarDataBr(enviado, 'data')}` : 'Ainda não enviado';
  });

  protected alternar(): void {
    this.definirSituacao.emit(this.plano()?.situacao === 'revisar' ? 'ativo' : 'revisar');
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }
}

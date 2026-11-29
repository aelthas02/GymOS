import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { Badge, Modal, Skeleton } from '@gymos/ui';
import type { AvaliacaoAberta } from '../models/saude';
import {
  comUmaCasa,
  comUnidade,
  medidaCurta,
  textoDaSituacao,
  tomDaSituacao,
} from '../utils/apresentacao';

/** A gaveta do "Ver": a avaliação inteira. A leitura já foi para o log de acesso da API. */
@Component({
  selector: 'app-gaveta-da-avaliacao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge, Modal, Skeleton],
  styles: `
    /* Fechada, a gaveta não ocupa lugar no fluxo da página. */
    :host,
    ui-modal {
      display: contents;
    }
    dl {
      display: grid;
      grid-template-columns: 130px 1fr;
      gap: 10px 12px;
      margin: 0 0 16px;
      font-size: 14px;
    }
    dt {
      color: var(--muted);
    }
    dd {
      margin: 0;
    }
    .aviso {
      margin: 0;
      color: var(--muted);
      font-size: 13px;
    }
    .erro {
      color: var(--badge-late-fg);
      font-size: 13px;
    }
  `,
  template: `
    <ui-modal
      variant="drawer"
      [open]="aberta()"
      [heading]="titulo()"
      (openChange)="aoMudar($event)"
    >
      @if (erro()) {
        <p class="erro" role="alert">{{ erro() }}</p>
      } @else if (avaliacao(); as atual) {
        <dl>
          <dt>Data</dt>
          <dd>{{ data() }}</dd>
          <dt>Situação</dt>
          <dd>
            <ui-badge [variant]="situacao().tom">{{ situacao().texto }}</ui-badge>
          </dd>
          <dt>Avaliador</dt>
          <dd>{{ atual.avaliadorNome }}</dd>
          @for (linha of linhas(); track linha.nome) {
            <dt>{{ linha.nome }}</dt>
            <dd>{{ linha.valor }}</dd>
          }
          <dt>Restrições</dt>
          <dd>{{ atual.restricoes ?? 'Nenhuma informada' }}</dd>
          <dt>No app do aluno</dt>
          <dd>{{ atual.mostrarNoApp ? 'Aparece' : 'Não aparece' }}</dd>
        </dl>
        <p class="aviso">Dado de saúde: esta leitura fica registrada no log de acesso.</p>
      } @else {
        <div aria-busy="true"><ui-skeleton height="240px" /></div>
      }
    </ui-modal>
  `,
})
export class GavetaDaAvaliacao {
  readonly aberta = input(false);
  readonly avaliacao = input<AvaliacaoAberta | null>(null);
  readonly erro = input<string | null>(null);
  readonly fechar = output<void>();

  protected readonly titulo = computed(() => this.avaliacao()?.alunoNome ?? 'Avaliação física');
  protected readonly data = computed(() => formatarDataBr(this.avaliacao()?.data ?? '', 'data'));
  protected readonly situacao = computed(() => {
    const atual = this.avaliacao();
    const situacao = atual?.situacao ?? 'em_dia';
    return {
      tom: tomDaSituacao(situacao),
      texto: textoDaSituacao(situacao, atual?.venceEmDias ?? null),
    };
  });
  protected readonly linhas = computed(() => {
    const atual = this.avaliacao();
    if (!atual) {
      return [];
    }
    return [
      { nome: 'Peso', valor: comUnidade(atual.pesoDecimos, ' kg') },
      { nome: 'Altura', valor: `${atual.alturaCm} cm` },
      { nome: 'IMC', valor: comUmaCasa(atual.imcDecimos) },
      { nome: 'Gordura', valor: comUnidade(atual.gorduraDecimos, '%') },
      { nome: 'Massa magra', valor: comUnidade(atual.massaMagraDecimos, ' kg') },
      { nome: 'Cintura', valor: comUnidade(atual.cinturaDecimos, ' cm', medidaCurta) },
      { nome: 'Quadril', valor: comUnidade(atual.quadrilDecimos, ' cm', medidaCurta) },
      { nome: 'Braço', valor: comUnidade(atual.bracoDecimos, ' cm', medidaCurta) },
    ];
  });

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }
}

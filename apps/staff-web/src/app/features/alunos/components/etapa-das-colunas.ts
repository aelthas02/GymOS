import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Badge, Button, Select, type SelectOption } from '@gymos/ui';
import { ImportacaoStore } from '../data-access/importacao.store';
import { CAMPOS_DE_IMPORTACAO, type Destino } from '../utils/planilha';
import { ESTILOS_DA_IMPORTACAO } from './estilos-da-importacao';

const OPCOES_DE_DESTINO: readonly SelectOption[] = [
  { value: '', label: 'Não importar' },
  ...CAMPOS_DE_IMPORTACAO.map((item) => ({ value: item.campo, label: item.rotulo })),
];

/**
 * "Confira as colunas": o mapeamento da planilha, os avisos e "Importar N alunos". Usa o
 * `ImportacaoStore` de quem hospeda (Importar alunos e o passo 5 dos Primeiros passos).
 */
@Component({
  selector: 'app-etapa-das-colunas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge, Button, Select],
  styles: [
    ESTILOS_DA_IMPORTACAO,
    `
      :host {
        display: block;
      }
      ui-select {
        min-width: 0;
      }
      :host ::ng-deep .importar__linha select {
        /* 40 px de conteúdo mais a borda, como no protótipo. */
        height: 42px;
        border-radius: 10px;
      }
      .importar__exemplo {
        min-width: 0;
        overflow: hidden;
        color: var(--muted);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .importar__aviso {
        margin: 0;
        padding: 12px 14px;
        border-radius: 12px;
        background: var(--badge-soon-bg);
        color: var(--badge-soon-fg);
        font-size: 13px;
        line-height: 1.5;
      }
      .importar__aviso--erro {
        background: var(--badge-late-bg);
        color: var(--badge-late-fg);
      }
    `,
  ],
  template: `
    <div class="importar__cabeca">
      <div class="importar__arquivo">
        Arquivo: {{ store.nomeDoArquivo() }}, {{ store.totalDeLinhas() }} linhas
      </div>
      <h2 class="importar__subtitulo">Confira as colunas</h2>
    </div>
    <div class="importar__rolagem">
      <div class="importar__grade">
        <div class="importar__linha importar__linha--titulo">
          <span>Coluna da planilha</span>
          <span>Exemplo</span>
          <span>Vai para o campo</span>
          <span>Situação</span>
        </div>
        @for (coluna of colunas(); track coluna.indice) {
          <div class="importar__linha">
            <b>{{ coluna.cabecalho }}</b>
            <span class="importar__exemplo">{{ coluna.exemplo }}</span>
            <ui-select
              [ariaLabel]="'Campo para a coluna ' + coluna.cabecalho"
              [options]="opcoesDeDestino"
              [value]="coluna.destino"
              (valueChange)="escolher(coluna.indice, $event)"
            />
            <ui-badge [variant]="coluna.destino === '' ? 'off' : 'ok'">
              {{ coluna.destino === '' ? 'Ignorada' : 'Ok' }}
            </ui-badge>
          </div>
        }
      </div>
    </div>
    <div class="importar__rodape">
      @if (store.camposObrigatoriosFaltando().length > 0) {
        <p class="importar__aviso importar__aviso--erro" role="alert">
          Escolha uma coluna para Nome e uma para CPF antes de importar.
        </p>
      } @else if (avisoDasLinhas()) {
        <p class="importar__aviso"><b>Atenção:</b> {{ avisoDasLinhas() }}</p>
      }
      @if (store.erroDaImportacao()) {
        <p class="importar__aviso importar__aviso--erro" role="alert">
          {{ store.erroDaImportacao() }}
        </p>
      }
      <div class="importar__acoes">
        <ui-button size="lg" variant="outline" (click)="store.voltarParaOEnvio()">
          Voltar
        </ui-button>
        <ui-button
          size="lg"
          variant="accent"
          [disabled]="!store.pode()"
          [loading]="store.importando()"
          (click)="store.importar()"
        >
          {{ textoDoBotao() }}
        </ui-button>
      </div>
    </div>
  `,
})
export class EtapaDasColunas {
  protected readonly store = inject(ImportacaoStore);
  protected readonly opcoesDeDestino = OPCOES_DE_DESTINO;

  /** Uma linha por coluna da planilha, com um exemplo (o primeiro valor preenchido). */
  protected readonly colunas = computed(() => {
    const planilha = this.store.planilha();
    const mapa = this.store.mapa();
    return (planilha?.cabecalhos ?? []).map((cabecalho, indice) => ({
      indice,
      cabecalho,
      exemplo:
        planilha?.linhas.map((linha) => linha[indice] ?? '').find((texto) => texto !== '') ?? '',
      destino: mapa[indice] ?? ('' as Destino),
    }));
  });
  protected readonly textoDoBotao = computed(() => {
    const total = this.store.aImportar();
    if (this.store.importando()) {
      const progresso = this.store.progresso();
      return progresso ? `Importando ${progresso.feitas} de ${progresso.total}` : 'Importando';
    }
    return total === 1 ? 'Importar 1 aluno' : `Importar ${total} alunos`;
  });
  protected readonly avisoDasLinhas = computed(() => {
    const invalidas = this.store.comCpfInvalido();
    const planos = this.store.planosFaltando().length;
    const partes: string[] = [];
    if (invalidas > 0) {
      partes.push(
        invalidas === 1
          ? '1 linha com CPF inválido será pulada'
          : `${invalidas} linhas com CPF inválido serão puladas`,
      );
    }
    if (planos > 0) {
      partes.push(
        planos === 1
          ? '1 plano da planilha ainda não existe em Planos'
          : `${planos} planos da planilha ainda não existem em Planos`,
      );
    }
    return partes.length > 0
      ? `${partes.join(' e ')}. Você recebe a lista para corrigir depois.`
      : null;
  });

  protected escolher(coluna: number, valor: string): void {
    this.store.escolherDestino(coluna, valor as Destino);
  }
}

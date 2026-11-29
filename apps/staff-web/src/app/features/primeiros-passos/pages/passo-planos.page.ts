import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { Button, Field, FieldControl } from '@gymos/ui';
import { concatMap, forkJoin, from, map, type Observable, of, switchMap, toArray } from 'rxjs';
import { ESTILOS_DOS_CAMPOS } from '../../configuracoes/components/estilos';
import { Recurso } from '../../configuracoes/data-access/recurso';
import type { Plano } from '../../planos/models/plano';
import { MolduraDoPasso } from '../components/moldura-do-passo';
import { AssistenteStore } from '../data-access/assistente.store';
import type { Progresso } from '../models/progresso';
import {
  type LinhaDePlano,
  linhasIniciais,
  mudancaDaLinha,
  novaLinhaExtra,
  planoDaLinha,
  problemaDaLinha,
} from '../utils/planos';

const PASSO = 2;

interface Dados {
  readonly progresso: Progresso;
  readonly planos: readonly Plano[];
}

type CampoDeTexto = 'nome' | 'valor' | 'duracao' | 'parcelas';

interface LinhaComProblema extends LinhaDePlano {
  readonly problema: string | null;
}

/** Passo 2 (`Passo2.html`): os planos sugeridos, gravados pelo domínio de Planos (T15a). */
@Component({
  selector: 'app-passo-planos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AssistenteStore],
  imports: [MolduraDoPasso, Field, FieldControl, Button],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      .plano {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: flex-end;
        padding: 14px 0;
        border-top: 1px solid var(--divider);
      }
      .plano input[type='checkbox'] {
        width: 22px;
        height: 22px;
        /* Só embaixo: as margens laterais ficam as nativas de cada navegador, como no protótipo. */
        margin-bottom: 10px;
        accent-color: var(--accent-text);
      }
      .plano__nome {
        flex: 1 1 140px;
      }
      .plano__valor {
        flex: 1 1 110px;
      }
      .plano__duracao {
        flex: 1 1 100px;
      }
      .plano__parcelas {
        flex: 1 1 80px;
      }
      .plano__problema {
        flex: 1 1 100%;
        margin: 0;
        color: var(--badge-late-fg);
        font-size: 13px;
      }
      .adicionar {
        padding-top: 14px;
        border-top: 1px solid var(--divider);
      }
    `,
  ],
  template: `
    <app-moldura-do-passo
      [passo]="2"
      titulo="Cadastre seus planos"
      descricao="Começamos com três modelos. Ajuste os valores e desmarque o que você não vende. O plano anual, por exemplo, pode durar 12 meses e ser pago em 9 parcelas."
      [estado]="dados.estado()"
      [ocupado]="assistente.ocupado()"
      [erro]="assistente.erro()"
      (continuar)="continuar()"
      (voltar)="assistente.voltar(2)"
      (pular)="pular()"
      (tentarDeNovo)="dados.carregar()"
    >
      @for (linha of linhas(); track linha.chave; let i = $index) {
        <div class="plano" role="group" [attr.aria-label]="'Plano ' + (i + 1)">
          <input
            type="checkbox"
            [attr.aria-label]="'Usar ' + (linha.nome || 'plano ' + (i + 1))"
            [checked]="linha.usar"
            (change)="marcar(linha.chave, $event)"
          />
          <ui-field class="plano__nome" label="Plano">
            <input
              uiFieldControl
              class="campo"
              maxlength="80"
              autocomplete="off"
              enterkeyhint="next"
              [value]="linha.nome"
              (input)="escrever(linha.chave, 'nome', $event)"
            />
          </ui-field>
          <ui-field class="plano__valor" label="Valor total (R$)">
            <input
              uiFieldControl
              class="campo"
              inputmode="decimal"
              autocomplete="off"
              enterkeyhint="next"
              [value]="linha.valor"
              (input)="escrever(linha.chave, 'valor', $event)"
            />
          </ui-field>
          <ui-field class="plano__duracao" label="Duração">
            <input
              uiFieldControl
              class="campo"
              autocomplete="off"
              enterkeyhint="next"
              [value]="linha.duracao"
              (input)="escrever(linha.chave, 'duracao', $event)"
            />
          </ui-field>
          <ui-field class="plano__parcelas" label="Parcelas">
            <input
              uiFieldControl
              class="campo"
              inputmode="numeric"
              autocomplete="off"
              enterkeyhint="next"
              [value]="linha.parcelas"
              (input)="escrever(linha.chave, 'parcelas', $event)"
            />
          </ui-field>
          @if (linha.problema) {
            <p class="plano__problema" role="alert">{{ linha.problema }}</p>
          }
        </div>
      }
      <div class="adicionar">
        <ui-button variant="outline" (click)="adicionar()">Adicionar outro plano</ui-button>
      </div>
    </app-moldura-do-passo>
  `,
})
export class PassoPlanosPage {
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly assistente = inject(AssistenteStore);

  protected readonly linhas = signal<readonly LinhaComProblema[]>([]);

  protected readonly dados = new Recurso<Dados>(() =>
    forkJoin({ progresso: this.assistente.ler(), planos: this.api.get('/api/planos') }),
  );

  constructor() {
    effect(() => {
      const dados = this.dados.dados();
      if (dados) {
        untracked(() =>
          this.linhas.set(
            linhasIniciais(dados.progresso, dados.planos).map((linha) => ({
              ...linha,
              problema: null,
            })),
          ),
        );
      }
    });
    this.dados.carregar();
  }

  protected marcar(chave: string, evento: Event): void {
    const usar = (evento.target as HTMLInputElement).checked;
    this.alterar(chave, { usar });
  }

  protected escrever(chave: string, campo: CampoDeTexto, evento: Event): void {
    this.alterar(chave, { [campo]: (evento.target as HTMLInputElement).value });
  }

  protected adicionar(): void {
    this.linhas.update((linhas) => [...linhas, { ...novaLinhaExtra(linhas), problema: null }]);
  }

  protected continuar(): void {
    const atual = this.dados.dados();
    if (!atual) {
      return;
    }
    // Uma linha extra deixada em branco não é um plano.
    const linhas = this.linhas().filter(
      (linha) => !linha.chave.startsWith('extra-') || linha.nome.trim() || linha.valor.trim(),
    );
    this.linhas.set(linhas.map((linha) => ({ ...linha, problema: problemaDaLinha(linha) })));
    if (this.linhas().some((linha) => linha.problema)) {
      return;
    }
    this.assistente.executar(
      this.gravar(atual).pipe(
        switchMap((ligacoes) =>
          this.assistente.registrar(atual.progresso, PASSO, 'concluido', { planos: ligacoes }),
        ),
      ),
      'Não foi possível salvar os planos.',
      () => this.assistente.avancar(PASSO),
    );
  }

  protected pular(): void {
    const atual = this.dados.dados();
    if (atual) {
      this.assistente.pular(atual.progresso, PASSO);
    }
  }

  private alterar(chave: string, mudanca: Partial<LinhaDePlano>): void {
    this.linhas.update((linhas) =>
      linhas.map((linha) =>
        linha.chave === chave ? { ...linha, ...mudanca, problema: null } : linha,
      ),
    );
  }

  /**
   * Grava as linhas uma a uma e devolve a ligação de cada linha ao plano. Os planos são relidos
   * antes: depois de uma falha no meio, continuar de novo reaproveita o que já foi criado.
   */
  private gravar(atual: Dados): Observable<Progresso['planos']> {
    return this.api.get('/api/planos').pipe(
      switchMap((planos) =>
        from(this.linhas()).pipe(
          concatMap((linha) => {
            const existente = planoDaLinha(linha, atual.progresso.planos, planos);
            const mudanca = mudancaDaLinha(linha, existente);
            const ligacao = (plano: Plano) => ({ chave: linha.chave, planoId: plano.id });
            if (!mudanca) {
              return of(existente ? ligacao(existente) : null);
            }
            return (
              mudanca.id
                ? this.api.put('/api/planos/{id}', mudanca.dados, { caminho: { id: mudanca.id } })
                : this.api.post('/api/planos', mudanca.dados)
            ).pipe(map(ligacao));
          }),
          toArray(),
          map((ligacoes) => ligacoes.filter((ligacao) => ligacao !== null)),
        ),
      ),
    );
  }
}

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  Badge,
  Button,
  FileDropzone,
  PageHeader,
  Stepper,
  type StepItem,
  ToastService,
} from '@gymos/ui';
import { AbasDeAlunos } from '../components/abas-de-alunos';
import { ESTILOS_DA_IMPORTACAO } from '../components/estilos-da-importacao';
import { EtapaDasColunas } from '../components/etapa-das-colunas';
import { ImportacaoStore } from '../data-access/importacao.store';
import { baixarTexto, celulaDeCsv } from '../utils/apresentacao';
import { MODELO_DE_PLANILHA } from '../utils/planilha';
import { baixarPlanilha } from '../utils/baixar-planilha';

const PASSOS: readonly StepItem[] = [
  { label: 'Enviar planilha' },
  { label: 'Conferir colunas' },
  { label: 'Revisar e importar' },
];

const TAMANHO_MAXIMO_EM_BYTES = 5 * 1024 * 1024;

/** Importar alunos (`/alunos/importar`, `Importar.html`). */
@Component({
  selector: 'app-importar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ImportacaoStore],
  imports: [
    PageHeader,
    AbasDeAlunos,
    Stepper,
    Button,
    Badge,
    FileDropzone,
    RouterLink,
    EtapaDasColunas,
  ],
  styles: [
    ESTILOS_DA_IMPORTACAO,
    `
      :host {
        display: flex;
        flex-direction: column;
        gap: 24px;
      }
      .importar__corpo {
        display: flex;
        flex-wrap: wrap;
        gap: 20px;
        align-items: flex-start;
      }
      aside {
        flex: 0 0 250px;
        align-self: flex-start;
        padding: 18px;
        border: 1px solid var(--border);
        border-radius: var(--radius-card);
        background: var(--surface);
        box-sizing: border-box;
      }
      .importar__titulo {
        margin-bottom: 10px;
        font-size: 13px;
        font-weight: var(--font-weight-semibold);
      }
      .importar__nota {
        margin: 14px 0 0;
        font-size: 12px;
        line-height: 1.5;
        color: var(--muted);
      }
      aside ui-button {
        display: inline-block;
        margin-top: 10px;
      }
      section {
        flex: 1 1 560px;
        min-width: 0;
        overflow: hidden;
        border: 1px solid var(--border);
        border-radius: var(--radius-card);
        background: var(--surface);
      }
      .importar__envio {
        padding: 0 20px 20px;
      }
      .importar__linha--relatorio {
        grid-template-columns: 70px minmax(140px, 1fr) minmax(130px, 0.8fr) 120px minmax(
            200px,
            1.6fr
          );
      }
      .importar__resumo {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
        padding: 0 20px 20px;
      }
      .importar__numero {
        flex: 1 1 140px;
        padding: 14px 16px;
        border: 1px solid var(--border);
        border-radius: var(--radius-card);
      }
      .importar__numero b {
        display: block;
        font-size: 26px;
      }
      .importar__numero span {
        font-size: 12px;
        color: var(--muted);
      }
      .importar__vazio {
        margin: 0;
        padding: 0 20px 20px;
        font-size: 14px;
        color: var(--muted);
      }
    `,
  ],
  template: `
    <ui-page-header
      heading="Alunos"
      subtitle="Importe os alunos do seu sistema anterior em poucos minutos."
      [breadcrumb]="[{ label: 'Alunos', link: '/alunos' }, { label: 'Importar alunos' }]"
      [help]="false"
    />

    <app-abas-de-alunos ativa="importar" />

    <div class="importar__corpo">
      <aside aria-label="Etapas da importação">
        <div class="importar__titulo">Importar alunos</div>
        <ui-stepper label="Etapas da importação" [steps]="passos" [current]="store.etapa() - 1" />
        <p class="importar__nota">Aceita .xlsx e .csv. Baixe o modelo pronto se preferir.</p>
        <ui-button variant="outline" (click)="baixarModelo()">Baixar modelo</ui-button>
      </aside>

      <section [attr.aria-label]="passos[store.etapa() - 1]?.label">
        @switch (store.etapa()) {
          @case (1) {
            <div class="importar__cabeca">
              <h2 class="importar__subtitulo">Envie a planilha</h2>
            </div>
            <div class="importar__envio">
              <ui-file-dropzone
                title="Arraste a planilha aqui"
                hint="Arquivos .xlsx ou .csv, de até 5 MB"
                buttonLabel="Escolher planilha"
                [accept]="tiposAceitos"
                [maxSize]="tamanhoMaximo"
                [disabled]="store.lendo()"
                [externalError]="store.erroDeLeitura() ?? undefined"
                (fileSelected)="store.enviarArquivo($event)"
              />
            </div>
          }
          @case (2) {
            <app-etapa-das-colunas />
          }
          @default {
            @if (store.relatorio(); as relatorio) {
              <div class="importar__cabeca">
                <div class="importar__arquivo">Arquivo: {{ store.nomeDoArquivo() }}</div>
                <h2 class="importar__subtitulo">Importação concluída</h2>
              </div>
              <div class="importar__resumo">
                <div class="importar__numero">
                  <b>{{ relatorio.criados }}</b><span>{{
                    relatorio.criados === 1 ? 'aluno criado' : 'alunos criados'
                  }}</span>
                </div>
                <div class="importar__numero">
                  <b>{{ puladas() }}</b><span>{{
                    puladas() === 1 ? 'linha pulada' : 'linhas puladas'
                  }}</span>
                </div>
                <div class="importar__numero">
                  <b>{{ paraCorrigir() }}</b><span>para corrigir</span>
                </div>
              </div>
              @if (relatorio.linhas.length > 0) {
                <div class="importar__rolagem">
                  <div class="importar__grade">
                    <div class="importar__linha importar__linha--relatorio importar__linha--titulo">
                      <span>Linha</span><span>Aluno</span><span>CPF</span><span>Situação</span
                      ><span>Motivo</span>
                    </div>
                    @for (linha of relatorio.linhas; track linha.linha) {
                      <div class="importar__linha importar__linha--relatorio">
                        <span>{{ linha.linha }}</span>
                        <span>{{ linha.nome || '—' }}</span>
                        <span>{{ linha.cpf || '—' }}</span>
                        <span>
                          <ui-badge [variant]="linha.situacao === 'pulada' ? 'late' : 'soon'">
                            {{ linha.situacao === 'pulada' ? 'Pulada' : 'Para corrigir' }}
                          </ui-badge>
                        </span>
                        <span>{{ linha.motivo }}</span>
                      </div>
                    }
                  </div>
                </div>
              } @else {
                <p class="importar__vazio">Nenhuma linha precisa de correção.</p>
              }
              <div class="importar__rodape">
                <div class="importar__acoes">
                  <ui-button size="lg" variant="outline" (click)="baixarRelatorio()">
                    Baixar relatório
                  </ui-button>
                  <div class="importar__acoes">
                    <ui-button size="lg" variant="outline" (click)="store.recomecar()">
                      Importar outra planilha
                    </ui-button>
                    <ui-button size="lg" variant="accent" routerLink="/alunos">
                      Ver lista de alunos
                    </ui-button>
                  </div>
                </div>
              </div>
            }
          }
        }
      </section>
    </div>
  `,
})
export class ImportarPage {
  protected readonly store = inject(ImportacaoStore);
  private readonly toast = inject(ToastService);

  protected readonly passos = PASSOS;
  protected readonly tiposAceitos = ['.xlsx', '.csv'];
  protected readonly tamanhoMaximo = TAMANHO_MAXIMO_EM_BYTES;

  protected readonly puladas = computed(
    () => this.store.relatorio()?.linhas.filter((linha) => linha.situacao === 'pulada').length ?? 0,
  );
  protected readonly paraCorrigir = computed(
    () =>
      this.store.relatorio()?.linhas.filter((linha) => linha.situacao === 'para_corrigir').length ??
      0,
  );

  /** Modelo `.xlsx` com cabeçalhos que o mapeamento automático reconhece e CPFs válidos de exemplo. */
  protected async baixarModelo(): Promise<void> {
    try {
      await baixarPlanilha('modelo-de-alunos.xlsx', MODELO_DE_PLANILHA);
    } catch {
      this.toast.show({ message: 'Não foi possível gerar o modelo.', tone: 'error' });
    }
  }

  protected baixarRelatorio(): void {
    const relatorio = this.store.relatorio();
    if (!relatorio) {
      return;
    }
    const linhas = relatorio.linhas.map((linha) =>
      [
        String(linha.linha),
        linha.nome,
        linha.cpf,
        linha.situacao === 'pulada' ? 'Pulada' : 'Para corrigir',
        linha.motivo,
      ]
        .map(celulaDeCsv)
        .join(';'),
    );
    baixarTexto(
      'relatorio-da-importacao.csv',
      ['Linha;Aluno;CPF;Situação;Motivo', ...linhas].join('\r\n'),
    );
  }
}

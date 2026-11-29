import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Button, FileDropzone, ToastService } from '@gymos/ui';
import { EtapaDasColunas } from '../../alunos/components/etapa-das-colunas';
import { ImportacaoStore } from '../../alunos/data-access/importacao.store';
import { baixarPlanilha } from '../../alunos/utils/baixar-planilha';
import { MODELO_DE_PLANILHA } from '../../alunos/utils/planilha';
import { Recurso } from '../../configuracoes/data-access/recurso';
import { GuiaDaPlanilha } from '../components/guia-da-planilha';
import { MolduraDoPasso } from '../components/moldura-do-passo';
import { AssistenteStore } from '../data-access/assistente.store';
import type { Progresso } from '../models/progresso';
import {
  LINHAS_MAXIMAS_DA_PLANILHA,
  resumoDaImportacao,
  soOCabecalho,
  textoDosImportados,
} from '../utils/importacao';

const PASSO = 5;
const TAMANHO_MAXIMO_EM_BYTES = 5 * 1024 * 1024;

/**
 * Passo 5 (`Passo5.html`): a importação do T15a com a etapa de colunas do T16. O resumo vai para o
 * progresso assim que a planilha é importada.
 */
@Component({
  selector: 'app-passo-importacao-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AssistenteStore, ImportacaoStore],
  imports: [MolduraDoPasso, FileDropzone, Button, GuiaDaPlanilha, EtapaDasColunas],
  styles: `
    .passo {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    :host ::ng-deep ui-file-dropzone .ui-dropzone {
      padding: 30px;
    }
    :host ::ng-deep ui-file-dropzone .ui-dropzone__titulo {
      font-size: 15px;
    }
    :host ::ng-deep ui-file-dropzone .ui-dropzone__acoes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: center;
      margin-top: 6px;
    }
    :host ::ng-deep ui-file-dropzone button {
      min-height: 40px;
    }
    .importacao__caixa {
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: 14px;
    }
    .importacao__resultado {
      display: flex;
      flex-direction: column;
      gap: 10px;
      align-items: flex-start;
      padding: 18px;
      font-size: 14px;
    }
    .importacao__nota {
      margin: 0;
      color: var(--muted);
      font-size: 13px;
      line-height: 1.5;
    }
  `,
  template: `
    <app-moldura-do-passo
      [passo]="5"
      titulo="Traga seus alunos"
      descricao="Importe a lista do sistema antigo. Você confere as colunas antes de confirmar."
      [estado]="dados.estado()"
      [ocupado]="assistente.ocupado() || importacao.importando()"
      [erro]="assistente.erro()"
      (continuar)="concluir()"
      (voltar)="assistente.voltar(5)"
      (pular)="pular()"
      (tentarDeNovo)="dados.carregar()"
    >
      <div class="passo">
        @switch (importacao.etapa()) {
          @case (1) {
            <ui-file-dropzone
              title="Arraste a planilha de alunos aqui"
              hint="Aceita .xlsx e .csv, até 5.000 linhas"
              [accept]="tiposAceitos"
              [maxSize]="tamanhoMaximo"
              [disabled]="importacao.lendo()"
              [externalError]="erroDaPlanilha()"
              (fileSelected)="enviarPlanilha($event)"
            >
              <ui-button dropzoneAction variant="outline" (click)="baixarModelo()">
                Baixar modelo
              </ui-button>
            </ui-file-dropzone>
            @if (resumo()) {
              <p class="importacao__nota" role="status">Já importados: {{ resumo() }}.</p>
            }
            <app-guia-da-planilha
              (baixarModelo)="baixarModelo()"
              (baixarExemplo)="baixarExemplo()"
            />
          }
          @case (2) {
            <div class="importacao__caixa">
              <app-etapa-das-colunas />
            </div>
          }
          @default {
            <div class="importacao__caixa importacao__resultado" role="status">
              <b>{{ resumo() }}</b>
              @if ((importado()?.linhasComProblema ?? 0) > 0) {
                <span class="importacao__nota">
                  Ao concluir, veja quais são em "Ver linhas para corrigir".
                </span>
              }
              <ui-button variant="outline" (click)="importacao.recomecar()">
                Importar outra planilha
              </ui-button>
            </div>
          }
        }
        <p class="importacao__nota">
          Prefere cadastrar um por um? Pule este passo e use Alunos, Cadastrar aluno. Você também
          pode importar depois em Alunos, aba Importar alunos.
        </p>
      </div>
    </app-moldura-do-passo>
  `,
})
export class PassoImportacaoPage {
  private readonly toast = inject(ToastService);
  protected readonly assistente = inject(AssistenteStore);
  protected readonly importacao = inject(ImportacaoStore);

  protected readonly tiposAceitos = ['.xlsx', '.csv'];
  protected readonly tamanhoMaximo = TAMANHO_MAXIMO_EM_BYTES;

  private readonly progresso = signal<Progresso | null>(null);
  protected readonly importado = computed(() => this.progresso()?.importacao ?? null);
  protected readonly resumo = computed(() => {
    const importado = this.importado();
    return importado ? textoDosImportados(importado) : null;
  });
  private readonly grandeDemais = signal(false);
  protected readonly erroDaPlanilha = computed(() =>
    this.grandeDemais()
      ? 'A planilha passa de 5.000 linhas. Divida em arquivos menores.'
      : (this.importacao.erroDeLeitura() ?? undefined),
  );

  protected readonly dados = new Recurso<Progresso>(() => this.assistente.ler());

  constructor() {
    effect(() => {
      const progresso = this.dados.dados();
      if (progresso) {
        untracked(() => this.progresso.set(progresso));
      }
    });
    effect(() => {
      const relatorio = this.importacao.relatorio();
      if (relatorio) {
        untracked(() => this.guardar(resumoDaImportacao(relatorio, this.importado())));
      }
    });
    this.dados.carregar();
  }

  protected async enviarPlanilha(arquivo: File): Promise<void> {
    this.grandeDemais.set(false);
    this.assistente.erro.set(null);
    await this.importacao.enviarArquivo(arquivo);
    if (this.importacao.totalDeLinhas() > LINHAS_MAXIMAS_DA_PLANILHA) {
      this.importacao.recomecar();
      this.grandeDemais.set(true);
    }
  }

  protected concluir(): void {
    const progresso = this.progresso();
    if (!progresso) {
      return;
    }
    if (this.importacao.etapa() === 2) {
      this.assistente.erro.set(
        'A planilha ainda não foi importada. Importe, volte ao envio ou use "Pular por agora".',
      );
      return;
    }
    this.assistente.executar(
      this.assistente.registrar(progresso, PASSO, progresso.importacao ? 'concluido' : 'pulado'),
      'Não foi possível concluir os primeiros passos.',
      () => this.assistente.avancar(PASSO),
    );
  }

  protected pular(): void {
    const progresso = this.progresso();
    if (progresso) {
      this.assistente.pular(progresso, PASSO);
    }
  }

  protected baixarModelo(): Promise<void> {
    return this.baixar('modelo-de-alunos.xlsx', soOCabecalho(MODELO_DE_PLANILHA));
  }

  protected baixarExemplo(): Promise<void> {
    return this.baixar('exemplo-de-alunos.xlsx', MODELO_DE_PLANILHA);
  }

  private async baixar(nome: string, linhas: readonly (readonly string[])[]): Promise<void> {
    try {
      await baixarPlanilha(nome, linhas);
    } catch {
      this.toast.show({ message: 'Não foi possível gerar o arquivo.', tone: 'error' });
    }
  }

  /** O resumo vale na tela mesmo se a gravação falhar; "Concluir" grava de novo. */
  private guardar(importado: NonNullable<Progresso['importacao']>): void {
    const atual = this.progresso();
    if (!atual) {
      return;
    }
    this.progresso.set({ ...atual, importacao: importado });
    this.assistente.executar(
      this.assistente.gravar(atual, { importacao: importado }),
      'Os alunos foram importados, mas o resumo não foi salvo.',
      () => undefined,
    );
  }
}

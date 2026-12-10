import { DatePipe, DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { Button, Modal, ToastService } from '@gymos/ui';
import { firstValueFrom } from 'rxjs';
import type { GeracaoDoPdf, PdfPronto } from '../models/aluno';
import { ESTILOS_DAS_JANELAS_DO_ACOMPANHAMENTO } from './estilos-do-acompanhamento';

const LIMITE_DE_PASSOS = 8;
const TAMANHO_DO_PASSO = 180;
/** O mesmo limite dos objetivos no cadastro do aluno. */
const TAMANHO_DO_OBJETIVO = 500;

type Etapa = 'carregando' | 'editando' | 'pronto' | 'erro';

/**
 * "Gerar PDF do acompanhamento": mostra os próximos passos sugeridos por regras para o professor
 * editar, remover ou acrescentar; gera o PDF (A4, uma página) e oferece baixar e enviar ao aluno.
 */
@Component({
  selector: 'app-janela-do-pdf',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Modal, DatePipe],
  styles: [
    ESTILOS_DAS_JANELAS_DO_ACOMPANHAMENTO,
    `
      .passos {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .passo {
        display: flex;
        gap: 8px;
        align-items: flex-start;
      }
      .passo__numero {
        flex: none;
        width: 18px;
        padding-top: 11px;
        color: var(--accent-text);
        font-size: 13px;
        font-weight: var(--font-weight-bold);
      }
      .passo textarea {
        flex: 1 1 auto;
        min-width: 0;
      }
      .passo__remover {
        flex: none;
        min-height: 44px;
        padding: 0 10px;
        border: 1px solid var(--border);
        border-radius: var(--radius-control);
        background: var(--surface);
        color: var(--muted);
        font: var(--font-weight-semibold) 13px var(--font);
        cursor: pointer;
      }
      .passo__remover:focus-visible,
      .link:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
      .acrescentar {
        align-self: flex-start;
      }
      h3 {
        margin: 6px 0 0;
        font-size: 14px;
        font-weight: var(--font-weight-bold);
      }
      .geracoes {
        display: flex;
        flex-direction: column;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .geracao {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 12px;
        align-items: center;
        justify-content: space-between;
        padding: 8px 0;
        border-top: 1px solid var(--divider);
        font-size: 13px;
      }
      .geracao__acoes {
        display: flex;
        gap: 12px;
      }
      .link {
        padding: 0;
        border: 0;
        background: none;
        color: var(--accent-text);
        font: var(--font-weight-semibold) 13px var(--font);
        text-decoration: underline;
        cursor: pointer;
      }
      .pronto {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 14px;
        border: 1px solid var(--border);
        border-radius: var(--radius-card);
        background: color-mix(in srgb, var(--accent) 8%, var(--surface));
      }
      .pronto__acoes {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .baixar {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        padding: 0 16px;
        border-radius: var(--radius-control);
        background: var(--accent);
        color: var(--accent-contrast);
        font: var(--font-weight-semibold) 14px var(--font);
        text-decoration: none;
      }
      .baixar:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
    `,
  ],
  template: `
    <ui-modal heading="PDF do acompanhamento" [open]="aberta()" (openChange)="aoMudar($event)">
      <div class="campos">
        @switch (etapa()) {
          @case ('carregando') {
            <p class="nota" aria-busy="true">Montando as sugestões...</p>
          }
          @case ('erro') {
            <p class="erro" role="alert">{{ erro() }}</p>
          }
          @case ('pronto') {
            @if (pronto(); as pdf) {
              <div class="pronto" role="status">
                <strong>PDF gerado em {{ pdf.geradoEm | date: 'dd/MM/yyyy HH:mm' }}</strong>
                <span class="nota">
                  A4, uma página. O link vale até {{ pdf.expiraEm | date: 'HH:mm' }}; depois, baixe
                  de novo pela lista.
                </span>
                <div class="pronto__acoes">
                  <a class="baixar" [href]="pdf.url" target="_blank" rel="noopener">Abrir PDF</a>
                  <ui-button
                    variant="outline"
                    [loading]="enviando() === pdf.id"
                    [disabled]="pdf.enviadoEm !== null"
                    (click)="enviar(pdf.id)"
                  >
                    {{ pdf.enviadoEm ? 'Enviado ao aluno' : 'Enviar ao aluno' }}
                  </ui-button>
                </div>
              </div>
            }
          }
          @default {
            <div class="rotulado">
              <label for="pdf-objetivo">Objetivo do aluno</label>
              <textarea
                id="pdf-objetivo"
                class="campo campo--texto"
                rows="2"
                [attr.maxlength]="tamanhoDoObjetivo"
                aria-describedby="pdf-objetivo-nota"
                [value]="objetivo()"
                (input)="objetivo.set(texto($event))"
              ></textarea>
              <p class="nota" id="pdf-objetivo-nota">
                {{
                  objetivoDoCadastro()
                    ? 'Vem do cadastro do aluno. O que você mudar aqui vale só para este PDF.'
                    : 'O aluno não tem objetivos no cadastro. Escreva um para este PDF ou deixe em branco.'
                }}
              </p>
            </div>
            <p class="nota">
              Sugestões geradas pelas regras (frequência, carga parada, reavaliação, nutrição e
              ritmo da meta). Edite, remova ou acrescente antes de gerar.
            </p>
            @if (!temMeta()) {
              <p class="nota">
                O aluno ainda não tem meta definida: o PDF traz linhas para escrever a meta à mão.
              </p>
            }
            <ol class="passos" aria-label="Próximos passos">
              @for (passo of passos(); track $index; let i = $index) {
                <li class="passo">
                  <span class="passo__numero" aria-hidden="true">{{ i + 1 }}.</span>
                  <textarea
                    class="campo campo--texto"
                    rows="2"
                    [attr.maxlength]="tamanhoDoPasso"
                    [attr.aria-label]="'Passo ' + (i + 1)"
                    [value]="passo"
                    (input)="editar(i, $event)"
                  ></textarea>
                  <button
                    type="button"
                    class="passo__remover"
                    [attr.aria-label]="'Remover o passo ' + (i + 1)"
                    (click)="remover(i)"
                  >
                    Remover
                  </button>
                </li>
              }
            </ol>
            @if (passos().length < limiteDePassos) {
              <ui-button class="acrescentar" variant="outline" size="sm" (click)="acrescentar()">
                Acrescentar passo
              </ui-button>
            }
            @if (erro(); as mensagem) {
              <p class="erro" role="alert">{{ mensagem }}</p>
            }
          }
        }
        @if (geracoes().length) {
          <h3>Gerados antes</h3>
          <ul class="geracoes">
            @for (geracao of geracoes(); track geracao.id) {
              <li class="geracao">
                <span>
                  {{ geracao.geradoEm | date: 'dd/MM/yyyy HH:mm' }} · {{ geracao.geradoPorNome }}
                  @if (geracao.enviadoEm) {
                    · enviado ao aluno
                  }
                </span>
                <span class="geracao__acoes">
                  <button type="button" class="link" (click)="baixar(geracao.id)">Baixar</button>
                  @if (!geracao.enviadoEm) {
                    <button type="button" class="link" (click)="enviar(geracao.id)">
                      Enviar ao aluno
                    </button>
                  }
                </span>
              </li>
            }
          </ul>
        }
      </div>
      <ui-button footer variant="outline" (click)="fechar.emit()">
        {{ etapa() === 'pronto' ? 'Fechar' : 'Cancelar' }}
      </ui-button>
      @if (etapa() === 'editando') {
        <ui-button footer variant="accent" [loading]="gerando()" (click)="gerar()">
          Gerar PDF
        </ui-button>
      }
    </ui-modal>
  `,
})
export class JanelaDoPdf {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly toast = inject(ToastService);
  private readonly documento = inject(DOCUMENT);

  readonly aberta = input(false);
  readonly alunoId = input.required<string>();
  readonly fechar = output<void>();

  protected readonly limiteDePassos = LIMITE_DE_PASSOS;
  protected readonly tamanhoDoPasso = TAMANHO_DO_PASSO;
  protected readonly etapa = signal<Etapa>('carregando');
  protected readonly tamanhoDoObjetivo = TAMANHO_DO_OBJETIVO;
  protected readonly passos = signal<string[]>([]);
  /** O objetivo impresso no PDF: começa com os objetivos do cadastro e pode ser editado. */
  protected readonly objetivo = signal('');
  protected readonly objetivoDoCadastro = signal<string | null>(null);
  protected readonly temMeta = signal(false);
  protected readonly geracoes = signal<GeracaoDoPdf[]>([]);
  protected readonly pronto = signal<PdfPronto | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly gerando = signal(false);
  protected readonly enviando = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.aberta()) {
        untracked(() => void this.carregar());
      }
    });
  }

  protected texto(evento: Event): string {
    return (evento.target as HTMLTextAreaElement).value;
  }

  protected editar(indice: number, evento: Event): void {
    const valor = (evento.target as HTMLTextAreaElement).value;
    this.passos.update((passos) => passos.map((passo, i) => (i === indice ? valor : passo)));
  }

  protected remover(indice: number): void {
    this.passos.update((passos) => passos.filter((_, i) => i !== indice));
  }

  protected acrescentar(): void {
    this.passos.update((passos) => [...passos, '']);
  }

  protected async gerar(): Promise<void> {
    const passos = this.passos()
      .map((passo) => passo.trim())
      .filter(Boolean);
    this.erro.set(null);
    this.gerando.set(true);
    try {
      const pdf = await firstValueFrom(
        this.api.post(
          '/api/acompanhamento/alunos/{alunoId}/pdf',
          { passos, objetivo: this.objetivo().trim() },
          { caminho: { alunoId: this.alunoId() } },
        ),
      );
      this.pronto.set(pdf);
      this.geracoes.update((geracoes) => [pdf, ...geracoes.filter((g) => g.id !== pdf.id)]);
      this.etapa.set('pronto');
    } catch (falha) {
      this.erro.set(mensagemDoErro(falha, 'Não foi possível gerar o PDF agora. Tente de novo.'));
    } finally {
      this.gerando.set(false);
    }
  }

  protected async enviar(id: string): Promise<void> {
    this.enviando.set(id);
    try {
      const enviada = await firstValueFrom(
        this.api.post('/api/acompanhamento/pdfs/{id}/enviar', undefined as never, {
          caminho: { id },
        }),
      );
      this.geracoes.update((geracoes) =>
        geracoes.map((geracao) => (geracao.id === id ? enviada : geracao)),
      );
      this.pronto.update((pdf) =>
        pdf?.id === id ? { ...pdf, enviadoEm: enviada.enviadoEm } : pdf,
      );
      this.toast.show({ message: 'PDF enviado ao aluno pelo app.', tone: 'success' });
    } catch (falha) {
      this.toast.show({
        message: mensagemDoErro(falha, 'Não foi possível enviar agora. Tente de novo.'),
        tone: 'error',
      });
    } finally {
      this.enviando.set(null);
    }
  }

  /** Nova URL assinada da geração e o download, como nos Relatórios. */
  protected async baixar(id: string): Promise<void> {
    try {
      const pdf = await firstValueFrom(
        this.api.get('/api/acompanhamento/pdfs/{id}', { caminho: { id } }),
      );
      const link = this.documento.createElement('a');
      link.href = pdf.url;
      link.download = pdf.nomeDoArquivo;
      link.rel = 'noopener';
      this.documento.body.append(link);
      link.click();
      link.remove();
    } catch (falha) {
      this.toast.show({
        message: mensagemDoErro(falha, 'Não foi possível baixar agora. Tente de novo.'),
        tone: 'error',
      });
    }
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }

  private async carregar(): Promise<void> {
    this.etapa.set('carregando');
    this.erro.set(null);
    this.pronto.set(null);
    try {
      const previa = await firstValueFrom(
        this.api.get('/api/acompanhamento/alunos/{alunoId}/pdf/previa', {
          caminho: { alunoId: this.alunoId() },
        }),
      );
      this.passos.set(previa.passos);
      this.objetivoDoCadastro.set(previa.objetivo);
      this.objetivo.set(previa.objetivo ?? '');
      this.temMeta.set(previa.temMeta);
      this.geracoes.set(previa.geracoes);
      this.etapa.set('editando');
    } catch (falha) {
      this.erro.set(mensagemDoErro(falha, 'Não foi possível montar as sugestões. Tente de novo.'));
      this.etapa.set('erro');
    }
  }
}

function mensagemDoErro(falha: unknown, padrao: string): string {
  if (falha instanceof HttpErrorResponse) {
    const mensagem = (falha.error as { message?: unknown } | null)?.message;
    if (typeof mensagem === 'string') {
      return mensagem;
    }
    if (Array.isArray(mensagem) && typeof mensagem[0] === 'string') {
      return mensagem[0];
    }
    if (falha.status === 403) {
      return 'Você não tem permissão para isso.';
    }
  }
  return padrao;
}

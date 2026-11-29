import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { Button, Field, FieldControl, FileDropzone, Modal } from '@gymos/ui';
import { ESTILOS_DOS_CAMPOS } from './estilos';

export interface CertificadoEscolhido {
  readonly arquivoBase64: string;
  readonly senha: string;
}

const TAMANHO_MAXIMO_DO_CERTIFICADO = 64 * 1024;

function emBase64(arquivo: File): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(String(leitor.result).split(',')[1] ?? '');
    leitor.onerror = () => rejeitar(leitor.error);
    leitor.readAsDataURL(arquivo);
  });
}

/** "Trocar" o certificado A1: o arquivo e a senha vão ao emissor; nada disso fica guardado na tela. */
@Component({
  selector: 'app-certificado-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Field, FieldControl, FileDropzone, Modal],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      .certificado {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
    `,
  ],
  template: `
    <ui-modal heading="Certificado digital A1" [(open)]="aberto">
      <div class="certificado">
        @if (aberto()) {
          <ui-file-dropzone
            title="Arquivo do certificado"
            [hint]="nomeDoArquivo() ?? 'Formato .pfx ou .p12'"
            [accept]="formatos"
            [maxSize]="tamanhoMaximo"
            (fileSelected)="escolher($event)"
          />
          <ui-field label="Senha do certificado">
            <input
              uiFieldControl
              class="campo"
              type="password"
              autocomplete="off"
              enterkeyhint="done"
              [value]="senha()"
              (input)="digitar($event)"
            />
          </ui-field>
          @if (aviso()) {
            <p class="texto" role="alert">{{ aviso() }}</p>
          }
        }
      </div>
      <ui-button footer variant="accent" [loading]="enviando()" (click)="confirmar()">
        Enviar certificado
      </ui-button>
      <ui-button footer variant="outline" (click)="aberto.set(false)">Cancelar</ui-button>
    </ui-modal>
  `,
})
export class CertificadoModal {
  readonly aberto = model(false);
  readonly enviando = input(false);
  /** Motivo da recusa devolvido pela API. */
  readonly erro = input<string | null>(null);

  readonly enviar = output<CertificadoEscolhido>();

  protected readonly formatos = ['.pfx', '.p12'];
  protected readonly tamanhoMaximo = TAMANHO_MAXIMO_DO_CERTIFICADO;
  protected readonly nomeDoArquivo = signal<string | null>(null);
  protected readonly senha = signal('');
  protected readonly aviso = signal<string | null>(null);
  private conteudo: string | null = null;

  constructor() {
    effect(() => this.aviso.set(this.erro()));
    effect(() => {
      // Fechou: a senha e o arquivo não ficam em memória.
      if (!this.aberto()) {
        this.conteudo = null;
        this.nomeDoArquivo.set(null);
        this.senha.set('');
      }
    });
  }

  protected async escolher(arquivo: File): Promise<void> {
    this.conteudo = await emBase64(arquivo);
    this.nomeDoArquivo.set(arquivo.name);
    this.aviso.set(null);
  }

  protected digitar(evento: Event): void {
    this.senha.set((evento.target as HTMLInputElement).value);
  }

  protected confirmar(): void {
    if (!this.conteudo || this.senha() === '') {
      this.aviso.set('Escolha o arquivo e informe a senha do certificado.');
      return;
    }
    this.enviar.emit({ arquivoBase64: this.conteudo, senha: this.senha() });
  }
}

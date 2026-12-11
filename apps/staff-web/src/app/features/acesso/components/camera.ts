import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ErrorState } from '@gymos/ui';

type EstadoDaCamera = 'parada' | 'pedindo' | 'ativa' | 'falha';

const BLOQUEADA = {
  titulo: 'Câmera bloqueada',
  instrucao:
    'Libere a câmera nas permissões do navegador (ícone ao lado do endereço) e toque em Tentar agora.',
};
const INDISPONIVEL = {
  titulo: 'Nenhuma câmera disponível',
  instrucao:
    'Conecte uma câmera a este computador, feche outros programas que a usam e toque em Tentar agora.',
};

/**
 * Pré-visualização para enquadrar o rosto. Só pede a permissão quando a pessoa toca na área; a
 * imagem não sai do navegador (a captura é feita no equipamento).
 */
@Component({
  selector: 'app-camera',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ErrorState],
  styles: `
    :host {
      display: block;
    }
    .area {
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      width: 100%;
      height: 124px;
      border: 2px dashed var(--border);
      border-radius: 12px;
      background: none;
      color: var(--muted);
      font: var(--font-weight-regular) 13px var(--font);
    }
    button.area {
      cursor: pointer;
    }
    button.area:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    video {
      display: block;
      width: 100%;
      max-height: 240px;
      border-radius: 12px;
      background: var(--nav-bg);
    }
  `,
  template: `
    @switch (estado()) {
      @case ('parada') {
        <button type="button" class="area" (click)="ligar()">Pré-visualização da câmera</button>
      }
      @case ('pedindo') {
        <div class="area" role="status">Aguardando a permissão da câmera…</div>
      }
      @case ('ativa') {
        <video
          #video
          autoplay
          playsinline
          aria-label="Pré-visualização da câmera"
          [muted]="true"
        ></video>
      }
      @default {
        <ui-error-state
          [heading]="falha().titulo"
          [description]="falha().instrucao"
          (retry)="ligar()"
        />
      }
    }
  `,
})
export class Camera {
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private fluxo: MediaStream | null = null;
  private destruida = false;

  protected readonly estado = signal<EstadoDaCamera>('parada');
  protected readonly falha = signal(INDISPONIVEL);

  constructor() {
    effect(() => {
      const elemento = this.video()?.nativeElement;
      if (elemento && this.fluxo) {
        elemento.srcObject = this.fluxo;
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.destruida = true;
      this.desligar();
    });
  }

  protected async ligar(): Promise<void> {
    this.estado.set('pedindo');
    try {
      this.fluxo = await navigator.mediaDevices.getUserMedia({ video: true });
      if (this.destruida) {
        this.desligar();
        return;
      }
      this.estado.set('ativa');
    } catch (erro) {
      const negada =
        erro instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(erro.name);
      this.falha.set(negada ? BLOQUEADA : INDISPONIVEL);
      this.estado.set('falha');
    }
  }

  private desligar(): void {
    this.fluxo?.getTracks().forEach((trilha) => trilha.stop());
    this.fluxo = null;
  }
}

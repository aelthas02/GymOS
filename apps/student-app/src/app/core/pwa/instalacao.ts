import { computed, Injectable, signal } from '@angular/core';
import { armazenamento } from '../armazenamento';

/** Evento do Chrome (Android) que permite abrir o convite nativo de instalação. */
interface ConviteNativo extends Event {
  prompt(): Promise<unknown>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type ModoDeInstalacao = 'nativo' | 'ios';

const CHAVE_DO_AGORA_NAO = 'gymos.aluno.instalacao-dispensada';

function ehIos(): boolean {
  // O iPad se apresenta como Mac; a tela de toque o entrega.
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

function estaInstalado(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Convite para instalar: no Android, o `beforeinstallprompt`; no iPhone, que não tem o evento, a
 * instrução de "Adicionar à Tela de Início". Precisa existir desde o começo para não perder o evento.
 */
@Injectable({ providedIn: 'root' })
export class InstalacaoDoApp {
  private readonly convite = signal<ConviteNativo | null>(null);
  private readonly instalado = signal(estaInstalado());
  private readonly dispensado = signal(armazenamento.ler<boolean>(CHAVE_DO_AGORA_NAO) === true);
  private readonly ios = ehIos();

  /** O que oferecer agora; `null` quando não há o que fazer ou a pessoa dispensou. */
  readonly modo = computed<ModoDeInstalacao | null>(() => {
    if (this.instalado() || this.dispensado()) {
      return null;
    }
    return this.convite() ? 'nativo' : this.ios ? 'ios' : null;
  });

  constructor() {
    window.addEventListener('beforeinstallprompt', (evento) => {
      evento.preventDefault();
      this.convite.set(evento as ConviteNativo);
    });
    window.addEventListener('appinstalled', () => this.instalado.set(true));
  }

  async instalar(): Promise<void> {
    const convite = this.convite();
    if (!convite) {
      return;
    }
    // O evento só vale uma vez.
    this.convite.set(null);
    await convite.prompt();
    if ((await convite.userChoice).outcome === 'accepted') {
      this.instalado.set(true);
    }
  }

  dispensar(): void {
    armazenamento.gravar(CHAVE_DO_AGORA_NAO, true);
    this.dispensado.set(true);
  }
}

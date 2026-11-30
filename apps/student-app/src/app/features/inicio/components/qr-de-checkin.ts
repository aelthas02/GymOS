import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  type OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import qrcode from 'qrcode-generator';
import { firstValueFrom } from 'rxjs';
import { mensagemDoErro } from '../../../core/mensagem-da-api';

/** Quanto antes de expirar o próximo QR é pedido. */
export const FOLGA_DA_RENOVACAO_EM_S = 15;
const NOVA_TENTATIVA_EM_MS = 3000;

/** O desenho do QR como um único caminho SVG (um quadrado por módulo escuro). */
function desenhar(token: string): { caminho: string; lado: number } {
  const codigo = qrcode(0, 'M');
  codigo.addData(token);
  codigo.make();
  const lado = codigo.getModuleCount();
  let caminho = '';
  for (let linha = 0; linha < lado; linha++) {
    for (let coluna = 0; coluna < lado; coluna++) {
      if (codigo.isDark(linha, coluna)) {
        caminho += `M${coluna} ${linha}h1v1h-1z`;
      }
    }
  }
  return { caminho, lado };
}

/**
 * QR rotativo de check-in (T23a) em tela cheia: fundo branco para o leitor, a tela mantida acesa e
 * um token novo antes de o atual vencer. O prazo conta a partir da resposta, então o relógio do
 * aparelho pode estar errado.
 */
@Component({
  selector: 'app-qr-de-checkin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'fechar.emit()' },
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 100;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 16px;
      padding: 24px;
      background: var(--surface);
      color: var(--ink);
      text-align: center;
    }
    h2 {
      margin: 0;
      font-size: 22px;
    }
    svg {
      width: min(84vw, 60vh, 420px);
      height: auto;
      fill: var(--ink);
    }
    p {
      margin: 0;
    }
  `,
  template: `
    <h2 #titulo id="qr-titulo" tabindex="-1">Check-in</h2>
    @if (desenho(); as qr) {
      <svg
        role="img"
        aria-label="QR Code de check-in"
        shape-rendering="crispEdges"
        [attr.viewBox]="'-2 -2 ' + (qr.lado + 4) + ' ' + (qr.lado + 4)"
      >
        <path [attr.d]="qr.caminho" />
      </svg>
      <p>Aproxime o código do leitor da catraca.</p>
      <p class="apagado">Muda sozinho. Aumente o brilho se o leitor não ler.</p>
    } @else if (erro()) {
      <p role="alert">{{ erro() }}</p>
    } @else {
      <p role="status">Gerando o código…</p>
    }
    <button type="button" class="botao botao--escuro" (click)="fechar.emit()">Fechar</button>
  `,
})
export class QrDeCheckin implements OnInit {
  private readonly api = inject(CLIENTE_DA_API);
  readonly fechar = output<void>();

  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');
  private readonly token = signal<string | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly desenho = computed(() => {
    const token = this.token();
    return token ? desenhar(token) : null;
  });

  private renovacao: ReturnType<typeof setTimeout> | undefined;
  private validade: ReturnType<typeof setTimeout> | undefined;
  private telaAcesa: WakeLockSentinel | null = null;
  private destruido = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      clearTimeout(this.renovacao);
      clearTimeout(this.validade);
      void this.telaAcesa?.release();
    });
  }

  ngOnInit(): void {
    void this.manterTelaAcesa();
    void this.emitir();
    queueMicrotask(() => this.titulo()?.nativeElement.focus());
  }

  private async manterTelaAcesa(): Promise<void> {
    try {
      this.telaAcesa = (await navigator.wakeLock?.request('screen')) ?? null;
      if (this.destruido) {
        void this.telaAcesa?.release();
      }
    } catch {
      // Sem suporte ou negado (economia de bateria): o QR funciona do mesmo jeito.
    }
  }

  private async emitir(): Promise<void> {
    try {
      const qr = await firstValueFrom(this.api.post('/api/app/acesso/qr', undefined as never));
      if (this.destruido) {
        return;
      }
      this.token.set(qr.token);
      this.erro.set(null);
      clearTimeout(this.validade);
      this.validade = setTimeout(() => this.token.set(null), qr.validadeSegundos * 1000);
      this.agendar(Math.max(1, qr.validadeSegundos - FOLGA_DA_RENOVACAO_EM_S) * 1000);
    } catch (erro) {
      if (this.destruido) {
        return;
      }
      this.erro.set(
        erro instanceof HttpErrorResponse && erro.status === 0
          ? 'Sem conexão: o código de check-in precisa de internet.'
          : mensagemDoErro(erro),
      );
      this.agendar(NOVA_TENTATIVA_EM_MS);
    }
  }

  private agendar(emMs: number): void {
    clearTimeout(this.renovacao);
    this.renovacao = setTimeout(() => void this.emitir(), emMs);
  }
}

import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API, URL_BASE_DA_API } from '@gymos/api-contracts';
import { catchError, defer, firstValueFrom, from, type Observable, of, timeout } from 'rxjs';
import { armazenamento } from '../armazenamento';

const CHAVE_DO_AGORA_NAO = 'gymos.aluno.push-dispensado';
const PRAZO_PARA_CANCELAR_MS = 4000;

export type ResultadoDaAtivacao = 'ativado' | 'negado' | 'falhou';

function bytesDaChave(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const binario = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  return Uint8Array.from(binario, (caractere) => caractere.charCodeAt(0));
}

const mesmosBytes = (a: ArrayBuffer | null | undefined, b: Uint8Array): boolean =>
  !!a && a.byteLength === b.length && new Uint8Array(a).every((byte, i) => byte === b[i]);

/** Nome do aparelho para a lista de inscrições: "Chrome no Android". */
function nomeDoAparelho(agente: string): string {
  const navegador = /Edg\//.test(agente)
    ? 'Edge'
    : /SamsungBrowser/.test(agente)
      ? 'Samsung Internet'
      : /Firefox|FxiOS/.test(agente)
        ? 'Firefox'
        : /Chrome|CriOS/.test(agente)
          ? 'Chrome'
          : /Safari/.test(agente)
            ? 'Safari'
            : 'Navegador';
  const sistema = /Android/.test(agente)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(agente)
      ? 'iOS'
      : 'computador';
  return `${navegador} no ${sistema}`;
}

/**
 * Web Push no navegador (T32): permissão, inscrição e envio aos endpoints do T13e. No iPhone só
 * existe com o app instalado na tela de início; sem suporte, nada é oferecido.
 */
@Injectable({ providedIn: 'root' })
export class PushDoApp {
  private readonly http = inject(HttpClient);
  private readonly api = inject(CLIENTE_DA_API);
  private readonly base = inject(URL_BASE_DA_API);

  private readonly suportado =
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  private readonly permissao = signal<NotificationPermission | null>(
    this.suportado ? Notification.permission : null,
  );
  private readonly dispensado = signal(armazenamento.ler<boolean>(CHAVE_DO_AGORA_NAO) === true);

  /** Mostrar a explicação com "Ativar avisos": ainda não respondeu e não disse "Agora não". */
  readonly deveConvidar = computed(() => this.permissao() === 'default' && !this.dispensado());

  dispensar(): void {
    armazenamento.gravar(CHAVE_DO_AGORA_NAO, true);
    this.dispensado.set(true);
  }

  /** Só por toque: o navegador recusa o pedido de permissão feito sem um gesto. */
  async ativar(): Promise<ResultadoDaAtivacao> {
    if (!this.suportado) {
      return 'falhou';
    }
    const resposta = await Notification.requestPermission();
    this.permissao.set(resposta);
    if (resposta !== 'granted') {
      return 'negado';
    }
    return (await this.inscrever()) ? 'ativado' : 'falhou';
  }

  /** Com a permissão já dada, reenvia a inscrição a cada entrada (o aluno do aparelho pode mudar). */
  async sincronizar(): Promise<void> {
    if (this.suportado && Notification.permission === 'granted') {
      await this.inscrever();
    }
  }

  /** Ao sair: o aparelho para de receber os avisos deste aluno. Nunca impede a saída. */
  cancelarInscricao(): Observable<unknown> {
    return defer(() => from(this.cancelar())).pipe(
      timeout(PRAZO_PARA_CANCELAR_MS),
      catchError(() => of(null)),
    );
  }

  /** Sessão expirada: sem token para avisar a API; o provedor responde 410 e ela remove. */
  async desinscreverNoNavegador(): Promise<void> {
    try {
      await (await this.inscricaoAtual())?.unsubscribe();
    } catch {
      // nada a desfazer
    }
  }

  private async inscricaoAtual(): Promise<PushSubscription | null> {
    if (!this.suportado) {
      return null;
    }
    const registro = await navigator.serviceWorker.getRegistration();
    return (await registro?.pushManager.getSubscription()) ?? null;
  }

  private async inscrever(): Promise<boolean> {
    try {
      // Sem registro (build de desenvolvimento), `ready` nunca resolveria.
      if (!(await navigator.serviceWorker.getRegistration())) {
        return false;
      }
      const registro = await navigator.serviceWorker.ready;
      const { chave } = await firstValueFrom(this.api.get('/api/app/push/chave-publica'));
      const bytes = bytesDaChave(chave);
      let inscricao = await registro.pushManager.getSubscription();
      if (inscricao && !mesmosBytes(inscricao.options.applicationServerKey, bytes)) {
        await inscricao.unsubscribe();
        inscricao = null;
      }
      inscricao ??= await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: bytes,
      });
      const { endpoint, keys } = inscricao.toJSON();
      if (!endpoint || !keys?.['p256dh'] || !keys['auth']) {
        return false;
      }
      await firstValueFrom(
        this.api.post('/api/app/push/inscricoes', {
          endpoint,
          keys: { p256dh: keys['p256dh'], auth: keys['auth'] },
          dispositivo: nomeDoAparelho(navigator.userAgent),
        }),
      );
      return true;
    } catch {
      return false;
    }
  }

  private async cancelar(): Promise<void> {
    const inscricao = await this.inscricaoAtual();
    if (!inscricao) {
      return;
    }
    try {
      // DELETE com corpo: o cliente tipado não o envia.
      await firstValueFrom(
        this.http.request('DELETE', `${this.base}/api/app/push/inscricoes`, {
          body: { endpoint: inscricao.endpoint },
        }),
      );
    } finally {
      await inscricao.unsubscribe();
    }
  }
}

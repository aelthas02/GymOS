import { inject, Injectable } from '@angular/core';
import { URL_BASE_DA_API } from '@gymos/api-contracts';
import { firstValueFrom, Observable } from 'rxjs';
import { AuthStore } from '../../../core/sessao/auth.store';
import type { MensagemAoVivo } from '../models/acesso';

export type EventoDoFluxo =
  | { tipo: 'conectado'; reconexao: boolean }
  | { tipo: 'desconectado' }
  | { tipo: 'sem-permissao' }
  | { tipo: 'mensagem'; mensagem: MensagemAoVivo };

/** Esperas entre tentativas; a última se repete. Voltam ao começo quando chega uma mensagem. */
const ESPERAS_DA_RECONEXAO_MS = [1_000, 2_000, 4_000, 8_000, 16_000, 30_000];
/** A API manda um `ping` a cada 25 s: tanto silêncio assim é conexão morta. */
const SILENCIO_MAXIMO_MS = 60_000;

/** Um bloco do `text/event-stream` (sem a linha em branco). `ping` e blocos sem dado não contam. */
function lerBloco(bloco: string): MensagemAoVivo | null {
  const linhas = bloco.split(/\r?\n/);
  if (linhas.some((linha) => linha.startsWith('event:') && linha.slice(6).trim() === 'ping')) {
    return null;
  }
  const dados = linhas
    .filter((linha) => linha.startsWith('data:'))
    .map((linha) => linha.slice(5).trimStart())
    .join('\n');
  if (dados === '') {
    return null;
  }
  try {
    const mensagem = JSON.parse(dados) as { tipo?: unknown };
    return mensagem.tipo === 'acesso' || mensagem.tipo === 'dispositivo'
      ? (mensagem as MensagemAoVivo)
      : null;
  } catch {
    return null;
  }
}

function esperar(ms: number, sinal: AbortSignal): Promise<void> {
  return new Promise((resolver) => {
    const fim = (): void => {
      clearTimeout(relogio);
      sinal.removeEventListener('abort', fim);
      resolver();
    };
    const relogio = setTimeout(fim, ms);
    sinal.addEventListener('abort', fim);
  });
}

/**
 * SSE de "Acessos de agora". A rota autentica só por Bearer, então o fluxo é lido com `fetch`
 * (o `EventSource` não manda cabeçalho). Reconecta sozinho com espera crescente; quem assina trata
 * a repetição de itens.
 */
@Injectable({ providedIn: 'root' })
export class FluxoAoVivo {
  private readonly auth = inject(AuthStore);
  private readonly base = inject(URL_BASE_DA_API);

  ouvir(): Observable<EventoDoFluxo> {
    return new Observable((assinante) => {
      const encerrar = new AbortController();
      const ciclo = async (): Promise<void> => {
        let tentativa = 0;
        let jaConectou = false;
        while (!encerrar.signal.aborted) {
          const conexao = new AbortController();
          const abortar = (): void => conexao.abort();
          encerrar.signal.addEventListener('abort', abortar);
          let silencio: ReturnType<typeof setTimeout> | undefined;
          const vigiar = (): void => {
            clearTimeout(silencio);
            silencio = setTimeout(abortar, SILENCIO_MAXIMO_MS);
          };
          try {
            vigiar();
            const token = this.auth.accessToken();
            const resposta = await fetch(`${this.base}/api/acesso/ao-vivo/stream`, {
              headers: { Accept: 'text/event-stream', Authorization: `Bearer ${token}` },
              signal: conexao.signal,
              cache: 'no-store',
            });
            if (resposta.status === 401) {
              // Token vencido: renova e tenta de novo; sem refresh, a sessão acabou.
              await firstValueFrom(this.auth.renovar()).catch(() =>
                firstValueFrom(this.auth.sessaoExpirada()),
              );
            } else if (resposta.status === 403) {
              assinante.next({ tipo: 'sem-permissao' });
              assinante.complete();
              return;
            } else if (resposta.ok && resposta.body) {
              assinante.next({ tipo: 'conectado', reconexao: jaConectou });
              jaConectou = true;
              const leitor = resposta.body.getReader();
              const texto = new TextDecoder();
              let resto = '';
              for (;;) {
                const { done, value } = await leitor.read();
                if (done) {
                  break;
                }
                vigiar();
                const blocos = (resto + texto.decode(value, { stream: true })).split(/\r?\n\r?\n/);
                resto = blocos.pop() ?? '';
                for (const bloco of blocos) {
                  tentativa = 0;
                  const mensagem = lerBloco(bloco);
                  if (mensagem) {
                    assinante.next({ tipo: 'mensagem', mensagem });
                  }
                }
              }
            }
          } catch {
            // Rede caiu ou a conexão foi abortada: cai na espera abaixo.
          } finally {
            clearTimeout(silencio);
            encerrar.signal.removeEventListener('abort', abortar);
          }
          if (encerrar.signal.aborted) {
            return;
          }
          assinante.next({ tipo: 'desconectado' });
          const espera = ESPERAS_DA_RECONEXAO_MS[tentativa] ?? ESPERAS_DA_RECONEXAO_MS.at(-1);
          tentativa += 1;
          await esperar(espera ?? 30_000, encerrar.signal);
        }
      };
      void ciclo();
      return () => encerrar.abort();
    });
  }
}

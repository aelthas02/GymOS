import type { HttpInterceptorFn } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { armazenamento } from '../armazenamento';

/**
 * Leva a requisição à academia demo mesmo num domínio só (a API só o aceita com a demo ligada). O
 * mesmo nome em CABECALHO_DA_DEMO da API.
 */
export const CABECALHO_DA_DEMO = { 'x-gymos-demo': '1' } as const;

/** Só a marca de que este aparelho está na demo; nenhum token vai para o armazenamento. */
const CHAVE_DO_MODO_DEMO = 'gymos.aluno.demo';

/**
 * Sessão na academia demo (D2), aberta pelo botão "Entrar com conta de teste" ou pelo link mágico.
 * Enquanto vale, toda chamada à API leva o cabeçalho da demo; a saída (ou a sessão recusada) desliga.
 */
@Injectable({ providedIn: 'root' })
export class ModoDemo {
  private readonly estado = signal(armazenamento.ler<boolean>(CHAVE_DO_MODO_DEMO) === true);

  readonly ativo = this.estado.asReadonly();

  ligar(): void {
    armazenamento.gravar(CHAVE_DO_MODO_DEMO, true);
    this.estado.set(true);
  }

  desligar(): void {
    armazenamento.apagar(CHAVE_DO_MODO_DEMO);
    this.estado.set(false);
  }
}

function ehDaApi(url: string): boolean {
  return url.replace(/^https?:\/\/[^/]+/, '').startsWith('/api/');
}

/** Põe o cabeçalho da demo nas chamadas à API enquanto o modo demo vale. */
export const modoDemoInterceptor: HttpInterceptorFn = (req, next) =>
  inject(ModoDemo).ativo() && ehDaApi(req.url)
    ? next(req.clone({ setHeaders: CABECALHO_DA_DEMO }))
    : next(req);

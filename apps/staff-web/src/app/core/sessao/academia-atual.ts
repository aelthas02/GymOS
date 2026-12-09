import type { HttpInterceptorFn } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import type { Schemas } from '@gymos/api-contracts';
import { armazenamento } from './armazenamento-local';

export type AcademiaDaSessao = Schemas['AcademiaDaSessaoDto'];
export type AcademiaDaPessoa = Schemas['AcademiaDaPessoaDto'];
export type EscolhaDeAcademia = Schemas['EscolhaDeAcademiaDto'];

/** O mesmo nome em CABECALHO_DA_ACADEMIA da API. */
export const CABECALHO_DA_ACADEMIA = 'x-gymos-academia';

/** "Lembrar a última academia neste aparelho": só o id da academia, nunca token. */
const CHAVE_DA_ULTIMA_ACADEMIA = 'gymos.painel.ultima-academia';

const CAMINHO_DO_LOGOTIPO = '/api/public/tenant/logotipo/';

/**
 * A academia da sessão no login único (sem subdomínio). Vem da resposta do login, da escolha, da
 * troca e do refresh (o cookie leva a academia); fica só em memória. Enquanto existe, toda chamada
 * à API leva o cabeçalho x-gymos-academia.
 */
@Injectable({ providedIn: 'root' })
export class AcademiaAtual {
  private readonly dados = signal<AcademiaDaSessao | null>(null);

  readonly academia = this.dados.asReadonly();

  definir(academia: AcademiaDaSessao | null | undefined): void {
    this.dados.set(academia ?? null);
  }

  limpar(): void {
    this.dados.set(null);
  }

  lembrada(): string | null {
    return armazenamento.ler<string>(CHAVE_DA_ULTIMA_ACADEMIA);
  }

  lembrar(academiaId: string | null): void {
    if (academiaId) {
      armazenamento.gravar(CHAVE_DA_ULTIMA_ACADEMIA, academiaId);
    } else {
      armazenamento.apagar(CHAVE_DA_ULTIMA_ACADEMIA);
    }
  }

  /** O logotipo enviado é servido na academia dele: sem subdomínio, a URL leva `?academia=`. */
  logotipo(url: string | null | undefined): string | null {
    const id = this.dados()?.id;
    if (!url || !id || !url.startsWith(CAMINHO_DO_LOGOTIPO) || url.includes('?')) {
      return url ?? null;
    }
    return `${url}?academia=${id}`;
  }
}

function ehDaApi(url: string): boolean {
  return url.replace(/^https?:\/\/[^/]+/, '').startsWith('/api/');
}

/** Põe o cabeçalho da academia da sessão nas chamadas à API. */
export const academiaInterceptor: HttpInterceptorFn = (req, next) => {
  const id = inject(AcademiaAtual).academia()?.id;
  return id && ehDaApi(req.url) && !req.headers.has(CABECALHO_DA_ACADEMIA)
    ? next(req.clone({ setHeaders: { [CABECALHO_DA_ACADEMIA]: id } }))
    : next(req);
};

import { inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { finalize, type Observable } from 'rxjs';
import type { Canal, Conexao } from '../utils/apresentacao';
import { Recurso } from './recurso';

/** Bloco "Redes sociais e WhatsApp" (`ConexoesMeta`, T13d): cada ação vale na hora. */
@Injectable()
export class RedesStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly conexoes = new Recurso<readonly Conexao[]>(() => this.api.get('/api/integracoes/meta'));
  /** Canal com uma ação em andamento. */
  readonly processando = signal<Canal | null>(null);

  /** Abre o fluxo oficial; quem chama leva o usuário para `urlDoFluxo`. */
  conectar(canal: Canal, redirecionarPara: string): Observable<Schemas['InicioDaConexaoDto']> {
    return this.acompanhar(
      canal,
      this.api.post(
        '/api/integracoes/meta/{canal}/conectar',
        { redirecionarPara },
        { caminho: { canal } },
      ),
    );
  }

  /** Volta do fluxo oficial, com o código e o `state` que a Meta devolveu. */
  retorno(canal: Canal, codigo: string, state: string): Observable<Conexao> {
    return this.acompanhar(
      canal,
      this.api.post(
        '/api/integracoes/meta/{canal}/retorno',
        { codigo, state },
        { caminho: { canal } },
      ),
    );
  }

  concluir(canal: Canal): Observable<Conexao> {
    return this.acompanhar(
      canal,
      this.api.post('/api/integracoes/meta/{canal}/concluir', undefined as never, {
        caminho: { canal },
      }),
    );
  }

  desconectar(canal: Canal): Observable<Conexao> {
    return this.acompanhar(
      canal,
      this.api.delete('/api/integracoes/meta/{canal}', { caminho: { canal } }),
    );
  }

  trocar(conexao: Conexao): void {
    this.conexoes.dados.update(
      (lista) => lista?.map((item) => (item.canal === conexao.canal ? conexao : item)) ?? null,
    );
  }

  private acompanhar<T>(canal: Canal, requisicao: Observable<T>): Observable<T> {
    this.processando.set(canal);
    return requisicao.pipe(finalize(() => this.processando.set(null)));
  }
}

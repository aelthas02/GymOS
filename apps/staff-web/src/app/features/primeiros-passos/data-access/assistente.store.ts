import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { finalize, map, type Observable, switchMap } from 'rxjs';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import type { Progresso, ProgressoParaSalvar, Situacao } from '../models/progresso';
import { proximoDestino, rotaDoPasso, TOTAL_DE_PASSOS } from '../utils/passos';

/**
 * O que os passos têm em comum: ler e gravar o progresso no servidor, mostrar que está salvando e
 * andar entre os passos. As regras de cada passo são dos domínios donos.
 */
@Injectable()
export class AssistenteStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly ocupado = signal(false);
  readonly erro = signal<string | null>(null);

  ler(): Observable<Progresso> {
    return this.api.get('/api/primeiros-passos');
  }

  /** Grava o progresso inteiro com as mudanças (repetir a gravação não duplica nada). */
  gravar(atual: Progresso, mudancas: Partial<ProgressoParaSalvar>): Observable<Progresso> {
    const { passoAtual, situacoes, planos, funcionarioIds, dispositivoId, importacao } = {
      ...atual,
      ...mudancas,
    };
    return this.api.put('/api/primeiros-passos', {
      passoAtual,
      situacoes,
      planos,
      funcionarioIds,
      dispositivoId,
      importacao,
    });
  }

  /** Marca o passo como concluído ou pulado; no último, conclui os primeiros passos. */
  registrar(
    atual: Progresso,
    passo: number,
    situacao: Situacao,
    mudancas: Partial<ProgressoParaSalvar> = {},
  ): Observable<Progresso> {
    const situacoes = [
      ...atual.situacoes.filter((item) => item.passo !== passo),
      { passo, situacao },
    ].sort((a, b) => a.passo - b.passo);
    const gravado = this.gravar(atual, { ...mudancas, situacoes, passoAtual: passo + 1 });
    return passo < TOTAL_DE_PASSOS
      ? gravado
      : gravado.pipe(
          switchMap(() => this.api.post('/api/primeiros-passos/concluir', undefined as never)),
          map((concluido) => concluido as Progresso),
        );
  }

  /** Roda uma gravação do passo: uma por vez, com o motivo da falha em `erro`. */
  executar<T>(acao: Observable<T>, mensagemPadrao: string, aoTerminar: (valor: T) => void): void {
    if (this.ocupado()) {
      return;
    }
    this.ocupado.set(true);
    this.erro.set(null);
    acao
      .pipe(
        finalize(() => this.ocupado.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: aoTerminar,
        error: (falha: unknown) => this.erro.set(mensagemDaApi(falha, mensagemPadrao)),
      });
  }

  /** "Pular por agora": guarda que o passo ficou para depois e segue. */
  pular(atual: Progresso, passo: number): void {
    this.executar(
      this.registrar(atual, passo, 'pulado'),
      'Não foi possível pular o passo. Tente de novo.',
      () => this.avancar(passo),
    );
  }

  avancar(passo: number): void {
    void this.router.navigateByUrl(proximoDestino(passo));
  }

  voltar(passo: number): void {
    void this.router.navigateByUrl(rotaDoPasso(passo - 1));
  }
}

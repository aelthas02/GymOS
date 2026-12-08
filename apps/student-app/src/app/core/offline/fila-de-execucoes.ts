import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { firstValueFrom } from 'rxjs';
import { armazenamento } from '../armazenamento';
import { AuthStore } from '../sessao/auth.store';

export type RegistroDeExecucao = Schemas['RegistrarExecucaoDto'];

export type Desmarcacao = Schemas['DesmarcarExecucaoDto'];

/** Marcar e desmarcar dividem a fila: o servidor recebe na ordem em que o aluno tocou. */
type ExecucaoPendente = { id: string; alunoId: string } & (
  { registro: RegistroDeExecucao; desmarcacao?: never } | { desmarcacao: Desmarcacao }
);

export const CHAVE_DA_FILA = 'gymos.aluno.fila-de-execucoes';

/** Vale tentar de novo: sem rede, servidor fora, sessão a renovar ou limite de requisições. */
function ehFalhaPassageira(erro: unknown): boolean {
  return (
    !(erro instanceof HttpErrorResponse) ||
    erro.status === 0 ||
    erro.status >= 500 ||
    [401, 408, 429].includes(erro.status)
  );
}

/**
 * Fila de sincronização das execuções de treino feitas sem rede. Mora no app, e não no service
 * worker, porque o token só existe em memória e o iPhone não tem Background Sync. Cada item guarda o
 * aluno: no mesmo aparelho, ninguém envia o treino de outro. A tela de Treino (T33) usa
 * `registrar` no lugar de chamar a API.
 */
@Injectable({ providedIn: 'root' })
export class FilaDeExecucoes {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly auth = inject(AuthStore);

  private readonly itens = signal(armazenamento.ler<ExecucaoPendente[]>(CHAVE_DA_FILA) ?? []);
  private enviando: Promise<void> | null = null;

  /** Execuções do aluno atual que ainda não chegaram ao servidor. */
  readonly pendentes = computed(
    () => this.itens().filter((item) => item.alunoId === this.auth.alunoId()).length,
  );

  constructor() {
    const aoReconectar = () => void this.sincronizar();
    window.addEventListener('online', aoReconectar);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('online', aoReconectar));
  }

  /** Entra na fila e tenta enviar já, na ordem em que foram feitas. */
  registrar(registro: RegistroDeExecucao): Promise<'enviada' | 'na-fila'> {
    const id = crypto.randomUUID();
    // A chave evita duplicar no reenvio, e o instante é o de agora, mesmo que o envio demore.
    return this.enfileirar({
      id,
      alunoId: this.alunoDaSessao(),
      registro: { chave: id, realizadoEm: new Date().toISOString(), ...registro },
    });
  }

  desmarcar(desmarcacao: Desmarcacao): Promise<'enviada' | 'na-fila'> {
    return this.enfileirar({
      id: crypto.randomUUID(),
      alunoId: this.alunoDaSessao(),
      desmarcacao: { realizadoEm: new Date().toISOString(), ...desmarcacao },
    });
  }

  sincronizar(): Promise<void> {
    this.enviando ??= this.enviarPendentes().finally(() => (this.enviando = null));
    return this.enviando;
  }

  private async enviarPendentes(): Promise<void> {
    for (;;) {
      const alunoId = this.auth.alunoId();
      const proximo = this.itens().find((item) => item.alunoId === alunoId);
      if (!proximo || !navigator.onLine) {
        return;
      }
      try {
        await this.enviar(proximo);
      } catch (erro) {
        if (ehFalhaPassageira(erro)) {
          return;
        }
        // O servidor recusou o dado: repetir não adianta e travaria os próximos.
        console.warn('Execução de treino recusada pelo servidor e retirada da fila.', erro);
      }
      this.guardar(this.itens().filter((item) => item.id !== proximo.id));
    }
  }

  private alunoDaSessao(): string {
    const alunoId = this.auth.alunoId();
    if (!alunoId) {
      throw new Error('Sem aluno na sessão.');
    }
    return alunoId;
  }

  /** O item entra na fila antes do primeiro `await`: a ordem é a das chamadas. */
  private async enfileirar(pendente: ExecucaoPendente): Promise<'enviada' | 'na-fila'> {
    this.guardar([...this.itens(), pendente]);
    await this.sincronizar();
    return this.itens().some((item) => item.id === pendente.id) ? 'na-fila' : 'enviada';
  }

  private enviar(item: ExecucaoPendente): Promise<unknown> {
    return firstValueFrom<unknown>(
      item.desmarcacao
        ? this.api.post('/api/app/treino/execucoes/desmarcar', item.desmarcacao)
        : this.api.post('/api/app/treino/execucoes', { chave: item.id, ...item.registro }),
    );
  }

  private guardar(itens: ExecucaoPendente[]): void {
    this.itens.set(itens);
    armazenamento.gravar(CHAVE_DA_FILA, itens);
  }
}

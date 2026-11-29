import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import {
  finalize,
  last,
  map,
  type Observable,
  type Subscription,
  switchMap,
  takeWhile,
  tap,
  timer,
} from 'rxjs';
import type {
  AgenteDaCatraca,
  Dispositivo,
  EstadoDaTela,
  RegrasDeAcesso,
  ResultadoDoTeste,
} from '../models/acesso';
import { estadoDoErro } from '../utils/apresentacao';

/** O agente responde no próximo batimento (até 30 s) e o teste expira em 60 s. */
const INTERVALO_DO_TESTE_MS = 2_000;
const TENTATIVAS_DO_TESTE = 35;

/** Leitura de um bloco da aba, com os estados obrigatórios (cada bloco tem a sua permissão). */
export class Bloco<T> {
  private readonly destroyRef = inject(DestroyRef);
  private leitura: Subscription | null = null;

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly dados = signal<T | null>(null);

  constructor(private readonly ler: () => Observable<T>) {}

  carregar(): void {
    this.estado.set('carregando');
    this.leitura?.unsubscribe();
    this.leitura = this.ler()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dados) => {
          this.dados.set(dados);
          this.estado.set('pronto');
        },
        error: (falha: unknown) => this.estado.set(estadoDoErro(falha)),
      });
  }
}

/** Aba "Catraca e dispositivos". */
@Injectable()
export class CatracaStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly destroyRef = inject(DestroyRef);

  readonly dispositivos = new Bloco<Dispositivo[]>(() =>
    this.api.get('/api/dispositivos').pipe(map((resposta) => resposta.itens)),
  );
  readonly regras = new Bloco<RegrasDeAcesso>(() => this.api.get('/api/configuracoes/acesso'));
  readonly agentes = new Bloco<AgenteDaCatraca[]>(() =>
    this.api
      .get('/api/agentes-da-catraca')
      .pipe(map((resposta) => resposta.itens.filter((agente) => agente.revogadoEm === null))),
  );

  readonly testando = signal<ReadonlySet<string>>(new Set());
  readonly salvandoRegras = signal(false);
  readonly agora = signal(new Date());

  carregar(): void {
    this.agora.set(new Date());
    this.dispositivos.carregar();
    this.regras.carregar();
    this.agentes.carregar();
  }

  /** Pede o ping ao agente e consulta o resultado até sair de "aguardando". */
  testar(dispositivoId: string): Observable<ResultadoDoTeste> {
    this.marcarTeste(dispositivoId, true);
    return this.api
      .post('/api/dispositivos/{id}/testes', undefined as never, {
        caminho: { id: dispositivoId },
      })
      .pipe(
        switchMap(({ comandoId }) =>
          timer(INTERVALO_DO_TESTE_MS, INTERVALO_DO_TESTE_MS).pipe(
            switchMap(() =>
              this.api.get('/api/agentes-da-catraca/testes/{comandoId}', {
                caminho: { comandoId },
              }),
            ),
            takeWhile(
              (resultado, i) => resultado.estado === 'aguardando' && i < TENTATIVAS_DO_TESTE,
              true,
            ),
            last(),
          ),
        ),
        finalize(() => this.marcarTeste(dispositivoId, false)),
        takeUntilDestroyed(this.destroyRef),
      );
  }

  salvarRegras(regras: RegrasDeAcesso): Observable<RegrasDeAcesso> {
    this.salvandoRegras.set(true);
    return this.api.put('/api/configuracoes/acesso', regras).pipe(
      tap((salvas) => this.regras.dados.set(salvas)),
      finalize(() => this.salvandoRegras.set(false)),
      takeUntilDestroyed(this.destroyRef),
    );
  }

  private marcarTeste(id: string, ativo: boolean): void {
    this.testando.update((atuais) => {
      const novos = new Set(atuais);
      if (ativo) {
        novos.add(id);
      } else {
        novos.delete(id);
      }
      return novos;
    });
  }
}

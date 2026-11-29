import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { forkJoin, map, type Observable, of, type Subscription } from 'rxjs';
import { FluxoAoVivo } from '../../acesso/data-access/fluxo-ao-vivo';
import type { AcessoDaRecepcao, CobrancaDeHoje, EstadoDaTela } from '../models/recepcao';
import { estadoDoErro } from './estado-do-erro';

/** Linhas de "Chegando agora". */
const CHEGADAS_NA_TELA = 6;
const ACESSOS_LIDOS = 50;

/**
 * Tela Recepção: "Cobranças de hoje" e "Chegando agora", que começa pela leitura dos acessos de hoje
 * e segue pelo SSE do T23b (precisa de `acesso:ver`). A cada conexão a lista é relida, para repor o
 * que passou fora do fluxo.
 */
@Injectable()
export class RecepcaoStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly fluxo = inject(FluxoAoVivo);
  private readonly destroyRef = inject(DestroyRef);
  private assinatura: Subscription | null = null;

  readonly podeVerAcessos = inject(PERMISSION_CHECKER).pode('acesso:ver');
  readonly estado = signal<EstadoDaTela>('carregando');
  readonly cobrancas = signal<readonly CobrancaDeHoje[]>([]);
  private readonly acessos = signal<readonly AcessoDaRecepcao[]>([]);
  readonly semConexao = signal(false);

  /** As últimas entradas do dia mais recente, da mais nova à mais antiga. */
  readonly chegadas = computed(() => {
    const entradas = this.acessos().filter((acesso) => acesso.direcao === 'entrada');
    const dia = entradas[0] && formatarDataBr(entradas[0].registradoEm);
    return entradas
      .filter((acesso) => formatarDataBr(acesso.registradoEm) === dia)
      .slice(0, CHEGADAS_NA_TELA);
  });

  carregar(): void {
    this.estado.set('carregando');
    forkJoin({
      cobrancas: this.api.get('/api/recepcao/cobrancas-de-hoje'),
      recentes: this.lerAcessos(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ cobrancas, recentes }) => {
          this.cobrancas.set(cobrancas);
          this.incluir(recentes);
          this.estado.set('pronto');
          this.ligar();
        },
        error: (falha: unknown) => this.estado.set(estadoDoErro(falha)),
      });
  }

  /** O check-in feito aqui aparece na hora, mesmo com o fluxo fora do ar. */
  atualizarAcessos(): void {
    this.lerAcessos()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (itens) => this.incluir(itens), error: () => undefined });
  }

  private lerAcessos(): Observable<AcessoDaRecepcao[]> {
    return this.podeVerAcessos
      ? this.api
          .get('/api/acesso/recentes', { consulta: { limite: ACESSOS_LIDOS } })
          .pipe(map(({ itens }) => itens))
      : of([]);
  }

  private ligar(): void {
    if (!this.podeVerAcessos) {
      return;
    }
    this.assinatura ??= this.fluxo
      .ouvir()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((evento) => {
        if (evento.tipo === 'desconectado' || evento.tipo === 'sem-permissao') {
          this.semConexao.set(true);
        } else if (evento.tipo === 'conectado') {
          this.semConexao.set(false);
          this.atualizarAcessos();
        } else if (evento.mensagem.tipo === 'acesso') {
          this.incluir([evento.mensagem]);
        }
      });
  }

  /** Junta sem repetir, do mais novo ao mais antigo. */
  private incluir(novos: readonly AcessoDaRecepcao[]): void {
    this.acessos.update((atuais) => {
      const porId = new Map(atuais.map((acesso) => [acesso.acessoId, acesso]));
      for (const acesso of novos) {
        porId.set(acesso.acessoId, acesso);
      }
      return [...porId.values()]
        .sort((a, b) => Date.parse(b.registradoEm) - Date.parse(a.registradoEm))
        .slice(0, ACESSOS_LIDOS);
    });
  }
}

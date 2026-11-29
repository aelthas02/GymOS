import { DestroyRef, inject, Injectable, signal, type WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import {
  debounce,
  forkJoin,
  interval,
  type Observable,
  Subject,
  type Subscription,
  tap,
  timer,
} from 'rxjs';
import type {
  AcessoAoVivo,
  AlertaDeDispositivo,
  AlertasDoDia,
  ContagemDeHoje,
  EstadoDaTela,
  FrequenciaPorHorario,
  OcupacaoAgora,
} from '../models/acesso';
import { diaEmSaoPaulo, estadoDoErro } from '../utils/apresentacao';
import { type EventoDoFluxo, FluxoAoVivo } from './fluxo-ao-vivo';

const LINHAS_NA_TELA = 50;
const MINUTO = 60_000;
/** Vários acessos seguidos pedem a ocupação e os alertas uma vez só. */
const ESPERA_DAS_LEITURAS_MS = 1_000;

/**
 * Aba "Acessos ao vivo": carga inicial por HTTP e, depois dela, o SSE. A cada conexão (a primeira e
 * as seguintes) a lista e os totais são lidos de novo, para repor o que passou fora do fluxo.
 */
@Injectable()
export class AoVivoStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly fluxo = inject(FluxoAoVivo);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mudancas = new Subject<void>();
  private assinatura: Subscription | null = null;
  /** Ids já mostrados: a reposição e o fluxo não repetem linha nem somam duas vezes. */
  private readonly vistos = new Set<string>();

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly contagem = signal<ContagemDeHoje | null>(null);
  readonly porHorario = signal<FrequenciaPorHorario | null>(null);
  readonly ocupacao = signal<OcupacaoAgora | null>(null);
  readonly alertasDoDia = signal<AlertasDoDia | null>(null);
  readonly alertasDeDispositivo = signal<readonly AlertaDeDispositivo[]>([]);
  readonly acessos = signal<readonly AcessoAoVivo[]>([]);
  readonly agora = signal(new Date());
  readonly semConexao = signal(false);

  constructor() {
    interval(MINUTO)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.agora.set(new Date());
        if (this.estado() === 'pronto') {
          // Quem entrou há muito tempo sem registrar saída deixa de contar.
          this.atualizarOcupacao();
        }
      });
    this.mudancas
      .pipe(
        debounce(() => timer(ESPERA_DAS_LEITURAS_MS)),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.atualizarOcupacao();
        this.atualizarAlertasDoDia();
      });
  }

  carregar(): void {
    this.estado.set('carregando');
    forkJoin({
      contagem: this.api.get('/api/acesso/frequencia/checkins-de-hoje'),
      porHorario: this.api.get('/api/acesso/frequencia/por-horario'),
      ocupacao: this.api.get('/api/acesso/ocupacao'),
      alertasDoDia: this.api.get('/api/acesso/alertas-do-dia'),
      dispositivos: this.api.get('/api/dispositivos/alertas'),
      recentes: this.lerRecentes(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dados) => {
          this.contagem.set(dados.contagem);
          this.porHorario.set(dados.porHorario);
          this.ocupacao.set(dados.ocupacao);
          this.alertasDoDia.set(dados.alertasDoDia);
          this.alertasDeDispositivo.set(dados.dispositivos.itens);
          this.incluir(dados.recentes.itens);
          this.agora.set(new Date());
          this.estado.set('pronto');
          this.ligar();
        },
        error: (falha: unknown) => this.estado.set(estadoDoErro(falha)),
      });
  }

  salvarCapacidade(capacidade: number | null): Observable<OcupacaoAgora> {
    return this.api
      .put('/api/acesso/capacidade', { capacidade })
      .pipe(tap((ocupacao) => this.ocupacao.set(ocupacao)));
  }

  private lerRecentes() {
    return this.api.get('/api/acesso/recentes', { consulta: { limite: LINHAS_NA_TELA } });
  }

  private ligar(): void {
    this.assinatura ??= this.fluxo
      .ouvir()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((evento) => this.tratar(evento));
  }

  private tratar(evento: EventoDoFluxo): void {
    switch (evento.tipo) {
      case 'desconectado':
        this.semConexao.set(true);
        break;
      case 'conectado':
        this.semConexao.set(false);
        this.ressincronizar();
        break;
      case 'sem-permissao':
        this.estado.set('sem-permissao');
        break;
      case 'mensagem':
        if (evento.mensagem.tipo === 'acesso') {
          this.registrar(evento.mensagem);
        } else {
          this.atualizarAlertasDeDispositivo();
        }
    }
  }

  /** O que passou antes da assinatura ou durante uma queda não volta pelo fluxo. */
  private ressincronizar(): void {
    this.reler(this.lerRecentes(), ({ itens }) => this.incluir(itens));
    this.atualizarContagem();
    this.atualizarOcupacao();
    this.atualizarAlertasDoDia();
    this.atualizarAlertasDeDispositivo();
  }

  /** Junta sem repetir, do mais novo ao mais antigo. */
  private incluir(novos: readonly AcessoAoVivo[]): void {
    const ineditos = novos.filter((acesso) => !this.vistos.has(acesso.acessoId));
    if (ineditos.length === 0) {
      return;
    }
    for (const acesso of ineditos) {
      this.vistos.add(acesso.acessoId);
    }
    this.acessos.update((atuais) =>
      [...ineditos, ...atuais]
        .sort((a, b) => Date.parse(b.registradoEm) - Date.parse(a.registradoEm))
        .slice(0, LINHAS_NA_TELA),
    );
  }

  private registrar(acesso: AcessoAoVivo): void {
    const contagem = this.contagem();
    if (this.vistos.has(acesso.acessoId) || !contagem) {
      return;
    }
    const dia = diaEmSaoPaulo(acesso.registradoEm);
    if (dia < contagem.dia) {
      // Sincronização atrasada do agente: não é um acesso de hoje.
      return;
    }
    this.agora.set(new Date());
    if (dia > contagem.dia) {
      // Virou o dia: a lista e os totais começam de novo.
      this.vistos.clear();
      this.acessos.set([]);
      this.incluir([acesso]);
      this.ressincronizar();
      return;
    }
    this.incluir([acesso]);
    // "Check-ins" são as entradas liberadas; negado conta em qualquer direção, como na API.
    if (acesso.resultado === 'negado') {
      this.contagem.set({ ...contagem, negados: contagem.negados + 1 });
    } else if (acesso.direcao === 'entrada') {
      this.contagem.set({ ...contagem, liberados: contagem.liberados + 1 });
    }
    this.mudancas.next();
  }

  private atualizarContagem(): void {
    this.reler(this.api.get('/api/acesso/frequencia/checkins-de-hoje'), (dados) =>
      this.contagem.set(dados),
    );
  }

  private atualizarOcupacao(): void {
    this.relerEm(this.api.get('/api/acesso/ocupacao'), this.ocupacao);
  }

  private atualizarAlertasDoDia(): void {
    this.relerEm(this.api.get('/api/acesso/alertas-do-dia'), this.alertasDoDia);
  }

  private atualizarAlertasDeDispositivo(): void {
    this.reler(this.api.get('/api/dispositivos/alertas'), ({ itens }) =>
      this.alertasDeDispositivo.set(itens),
    );
  }

  private relerEm<T>(leitura: Observable<T>, destino: WritableSignal<T | null>): void {
    this.reler(leitura, (dados) => destino.set(dados));
  }

  /** Releitura em segundo plano: a falha mantém o que já está na tela. */
  private reler<T>(leitura: Observable<T>, aplicar: (dados: T) => void): void {
    leitura
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: aplicar, error: () => undefined });
  }
}

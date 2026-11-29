import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { forkJoin, interval, type Observable, type Subscription } from 'rxjs';
import type {
  AcessoAoVivo,
  AlertaDeDispositivo,
  ContagemDeHoje,
  EstadoDaTela,
  FrequenciaPorHorario,
} from '../models/acesso';
import { diaEmSaoPaulo, estadoDoErro } from '../utils/apresentacao';
import { type EventoDoFluxo, FluxoAoVivo } from './fluxo-ao-vivo';

const LINHAS_NA_TELA = 50;
const MINUTO = 60_000;

/**
 * Aba "Acessos ao vivo": carga inicial por HTTP e, depois dela, o SSE. A API não lista os acessos
 * anteriores, então "Acessos de agora" começa vazia e cresce com o fluxo.
 */
@Injectable()
export class AoVivoStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly fluxo = inject(FluxoAoVivo);
  private readonly destroyRef = inject(DestroyRef);
  private assinatura: Subscription | null = null;
  /** Ids já mostrados: a reconexão não repete linha nem soma duas vezes. */
  private readonly vistos = new Set<string>();

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly contagem = signal<ContagemDeHoje | null>(null);
  readonly porHorario = signal<FrequenciaPorHorario | null>(null);
  readonly alertasDeDispositivo = signal<readonly AlertaDeDispositivo[]>([]);
  readonly acessos = signal<readonly AcessoAoVivo[]>([]);
  readonly agora = signal(new Date());
  readonly semConexao = signal(false);

  constructor() {
    interval(MINUTO)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.agora.set(new Date()));
  }

  carregar(): void {
    this.estado.set('carregando');
    forkJoin({
      contagem: this.lerContagem(),
      porHorario: this.api.get('/api/acesso/frequencia/por-horario'),
      alertas: this.api.get('/api/dispositivos/alertas'),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ contagem, porHorario, alertas }) => {
          this.contagem.set(contagem);
          this.porHorario.set(porHorario);
          this.alertasDeDispositivo.set(alertas.itens);
          this.agora.set(new Date());
          this.estado.set('pronto');
          this.ligar();
        },
        error: (falha: unknown) => this.estado.set(estadoDoErro(falha)),
      });
  }

  private lerContagem(): Observable<ContagemDeHoje> {
    return this.api.get('/api/acesso/frequencia/checkins-de-hoje');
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
        // O que passou durante a queda não volta pelo fluxo: os totais vêm de novo da API.
        if (evento.reconexao) {
          this.atualizarContagem();
          this.atualizarAlertas();
        }
        break;
      case 'sem-permissao':
        this.estado.set('sem-permissao');
        break;
      case 'mensagem':
        if (evento.mensagem.tipo === 'acesso') {
          this.registrar(evento.mensagem);
        } else {
          this.atualizarAlertas();
        }
    }
  }

  private registrar(acesso: AcessoAoVivo): void {
    if (this.vistos.has(acesso.acessoId)) {
      return;
    }
    this.vistos.add(acesso.acessoId);
    this.acessos.update((atuais) => [acesso, ...atuais].slice(0, LINHAS_NA_TELA));
    this.agora.set(new Date());
    const contagem = this.contagem();
    if (!contagem) {
      return;
    }
    const dia = diaEmSaoPaulo(acesso.registradoEm);
    if (dia > contagem.dia) {
      this.atualizarContagem();
    } else if (dia === contagem.dia) {
      // "Check-ins" são as entradas liberadas; negado conta em qualquer direção, como na API.
      if (acesso.resultado === 'negado') {
        this.contagem.set({ ...contagem, negados: contagem.negados + 1 });
      } else if (acesso.direcao === 'entrada') {
        this.contagem.set({ ...contagem, liberados: contagem.liberados + 1 });
      }
    }
  }

  private atualizarContagem(): void {
    this.lerContagem()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (contagem) => this.contagem.set(contagem), error: () => undefined });
  }

  private atualizarAlertas(): void {
    this.api
      .get('/api/dispositivos/alertas')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ itens }) => this.alertasDeDispositivo.set(itens),
        error: () => undefined,
      });
  }
}

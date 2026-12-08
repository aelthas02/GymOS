import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { type ConfiguracaoDeTutorial, EmptyState, Modal } from '@gymos/ui';
import { Tela } from '../../../core/componentes/tela';
import { diaCompleto, diaEmSaoPaulo } from '../../../core/datas';
import { type Aula, AulasStore } from '../data-access/aulas.store';

type Selo = 'reservado' | 'fila' | 'vagas' | 'neutro';
type Acao = 'reservar' | 'confirmar' | 'cancelar' | null;

interface Cartao {
  texto: string;
  detalhe: string;
  selo: Selo;
  acao: Acao;
}

const horaDe = (instante: string): string =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(new Date(instante))
    .replace(':', 'h');

/** O que o cartão mostra e o que o toque faz. Vagas, prazos e situação vêm da API. */
function cartaoDa(aula: Aula): Cartao {
  const professor =
    aula.descricao ?? (aula.professorNome ? `Prof. ${aula.professorNome.split(' ')[0]}` : '');
  const minha = aula.minhaReserva;
  const cartao = (
    texto: string,
    selo: Selo = 'neutro',
    acao: Acao = null,
    detalhe = professor,
  ): Cartao => ({ texto, selo, acao, detalhe });

  switch (minha?.situacao) {
    case 'reservada':
      return cartao(
        'Reservado',
        'reservado',
        'cancelar',
        minha.posto ? `${minha.posto} reservada` : 'Vaga reservada',
      );
    case 'na_fila':
      return cartao(
        'Na fila',
        'fila',
        'cancelar',
        aula.descricao ??
          (minha.posicaoNaFila ? `Posição ${minha.posicaoNaFila} na fila` : professor),
      );
    case 'aguardando_confirmacao':
      return cartao(
        'Confirmar',
        'reservado',
        'confirmar',
        minha.confirmarAte
          ? `Vaga liberada, confirme até ${horaDe(minha.confirmarAte)}`
          : 'Vaga liberada para você',
      );
    case 'falta':
      return cartao('Falta');
    case 'presente':
      return cartao('Presente');
  }
  if (!aula.exigeReserva) {
    return cartao('Sem reserva');
  }
  if (!aula.incluidaNoPlano) {
    return cartao('Indisponível', 'neutro', null, 'Fora do seu plano');
  }
  const vagas = `${aula.vagasLivres} ${aula.vagasLivres === 1 ? 'vaga' : 'vagas'}`;
  if (!aula.reservaAberta) {
    return cartao(aula.vagasLivres > 0 ? vagas : 'Lotada');
  }
  if (aula.vagasLivres > 0) {
    return cartao(vagas, 'vagas', 'reservar');
  }
  return aula.listaDeEspera ? cartao('Entrar na fila', 'vagas', 'reservar') : cartao('Lotada');
}

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'dias', numero: 1, texto: 'Escolha o dia' },
    { alvo: 'filtros', numero: 2, texto: 'Filtre pela modalidade' },
    { alvo: 'aula', numero: 3, texto: 'Toque nas vagas para reservar' },
    { alvo: 'reservas', numero: 4, texto: 'Suas reservas da semana' },
  ],
};

@Component({
  selector: 'app-aulas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Modal, Tela],
  providers: [AulasStore],
  styles: `
    .dia {
      display: flex;
      flex: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      /* Os seis dias cabem na tela, mesmo na de 360 px. */
      width: calc((100% - 40px) / 6);
      min-height: 60px;
      padding: 0;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-bold) 18px/24px var(--font);
      cursor: pointer;
    }
    .dia small {
      font-size: 12px;
      line-height: 16px;
      font-weight: var(--font-weight-semibold);
      color: var(--muted);
    }
    .dia[aria-pressed='true'] {
      border-color: var(--accent-strong);
      background: var(--accent-strong);
      color: var(--on-accent-strong);
    }
    .dia[aria-pressed='true'] small {
      color: var(--on-accent-strong-muted);
    }
    /* A semana (Seg a Sáb) ocupa a largura do celular; a seguinte fica logo depois, rolando. */
    .dia--fim {
      margin-right: 12px;
    }
    .aula {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px;
    }
    .hora {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 64px;
      height: 56px;
      border-radius: var(--radius-control);
      background: var(--accent-soft);
      font-size: 15px;
      font-weight: var(--font-weight-bold);
      font-variant-numeric: tabular-nums;
    }
    .meio {
      flex: 1;
      min-width: 0;
    }
    .nome {
      font-size: 16px;
      line-height: 24px;
      font-weight: var(--font-weight-bold);
    }
    /* Botão: 44 px, preenchido ou contornado. Informação: pílula baixa, sem contorno. */
    .selo {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 96px;
      max-width: 40%;
      padding: 4px 12px;
      border: 2px solid transparent;
      font: var(--font-weight-bold) 13px var(--font);
      text-align: center;
      white-space: normal;
    }
    span.selo {
      min-height: 32px;
    }
    button.selo {
      min-height: 44px;
      border-radius: var(--radius-control);
      cursor: pointer;
    }
    .selo--vagas {
      border-color: var(--accent-strong);
      background: var(--surface);
      color: var(--ink);
    }
    .selo--reservado {
      background: var(--accent);
      color: var(--accent-contrast);
    }
    .selo--fila {
      border-color: var(--state-warn-border);
      background: var(--badge-soon-bg);
      color: var(--badge-soon-fg);
    }
    .selo--neutro {
      background: var(--divider);
      color: var(--muted);
    }
    .rodape {
      text-align: center;
    }
  `,
  template: `
    <app-tela
      [tutorial]="tutorial"
      titulo="Aulas"
      sobretitulo="Reserve sua vaga em segundos"
      [estado]="store.recurso.estado()"
      (tentar)="store.recurso.carregar()"
    >
      <div class="chips" role="group" aria-label="Dia" data-tutorial="dias">
        @for (dia of store.dias; track dia.data) {
          <button
            type="button"
            class="dia"
            [class.dia--fim]="dia.fimDaSemana"
            [attr.aria-pressed]="dia.data === store.dia()"
            [attr.aria-label]="dia.nome + ', dia ' + dia.numero"
            (click)="store.escolherDia(dia.data)"
          >
            <small>{{ dia.nome }}</small>
            {{ dia.numero }}
          </button>
        }
      </div>
      <div class="chips" role="group" aria-label="Modalidade" data-tutorial="filtros">
        @for (filtro of store.filtros(); track filtro) {
          <button
            type="button"
            class="chip"
            [attr.aria-pressed]="filtro === store.filtro()"
            (click)="store.filtrar(filtro)"
          >
            {{ filtro }}
          </button>
        }
      </div>

      @if (store.recado(); as recado) {
        <p class="cartao recado" [class.recado--erro]="recado.erro" role="status">
          {{ recado.texto }}
        </p>
      }
      @if (store.bloqueadoAte(); as ate) {
        <p class="cartao recado recado--erro">
          Reservas bloqueadas por faltas até {{ dataDe(ate) }}.
        </p>
      }

      @for (aula of store.aulas(); track aula.aulaId + aula.horario) {
        @let cartao = cartaoDa(aula);
        <section
          class="cartao aula"
          [attr.aria-label]="aula.nome + ', ' + aula.horario"
          [attr.data-tutorial]="$first ? 'aula' : null"
        >
          <div class="hora">{{ aula.horario.replace(':', 'h') }}</div>
          <div class="meio">
            <div class="nome">{{ aula.nome }}</div>
            <div class="apagado">{{ cartao.detalhe }}</div>
          </div>
          @if (cartao.acao) {
            <button
              type="button"
              class="selo selo--{{ cartao.selo }}"
              [disabled]="store.ocupado()"
              (click)="tocar(aula, cartao.acao)"
            >
              @if (cartao.texto === 'Reservado') {
                <span aria-hidden="true">✓&nbsp;</span>
              }
              {{ cartao.texto }}
            </button>
          } @else {
            <span class="selo selo--{{ cartao.selo }}">{{ cartao.texto }}</span>
          }
        </section>
      } @empty {
        @if (store.carregandoODia()) {
          @if (!store.recado()?.erro) {
            <p class="recado apagado" role="status">Carregando as aulas…</p>
          }
        } @else {
          <section class="cartao">
            <ui-empty-state heading="Nenhuma aula neste dia" description="Escolha outro dia." />
          </section>
        }
      }

      <div class="apagado rodape" data-tutorial="reservas">
        {{ store.reservasDaSemana() }}
        {{ store.reservasDaSemana() === 1 ? 'reserva' : 'reservas' }} esta semana.
        @if (store.cancelarAteHoras(); as horas) {
          Cancele até {{ horas }} {{ horas === 1 ? 'hora' : 'horas' }} antes.
        }
      </div>
    </app-tela>

    @if (cancelando(); as aula) {
      @let naFila = aula.minhaReserva?.situacao === 'na_fila';
      <ui-modal
        [open]="true"
        (openChange)="cancelando.set(null)"
        [heading]="naFila ? 'Sair da fila' : 'Cancelar reserva'"
      >
        <div class="pilha">
          <p class="recado">{{ aula.nome }}, {{ aula.horario.replace(':', 'h') }}.</p>
          @if (!naFila) {
            <p class="recado">Cancelar depois do prazo da academia conta como falta.</p>
          }
          <button type="button" class="botao botao--escuro" (click)="confirmarCancelamento(aula)">
            {{ naFila ? 'Sair da fila' : 'Confirmar cancelamento' }}
          </button>
          <button type="button" class="botao" (click)="cancelando.set(null)">Voltar</button>
        </div>
      </ui-modal>
    }
  `,
})
export class AulasPage implements OnInit {
  protected readonly tutorial = TUTORIAL;
  protected readonly store = inject(AulasStore);
  protected readonly cancelando = signal<Aula | null>(null);
  protected readonly cartaoDa = cartaoDa;

  ngOnInit(): void {
    void this.store.recurso.carregar();
  }

  protected dataDe(instante: string): string {
    return diaCompleto(diaEmSaoPaulo(new Date(instante)));
  }

  protected tocar(aula: Aula, acao: Acao): void {
    if (acao === 'reservar') {
      void this.store.reservar(aula);
    } else if (acao === 'confirmar' && aula.minhaReserva) {
      void this.store.confirmar(aula.minhaReserva.id);
    } else if (acao === 'cancelar') {
      this.cancelando.set(aula);
    }
  }

  protected confirmarCancelamento(aula: Aula): void {
    this.cancelando.set(null);
    if (aula.minhaReserva) {
      void this.store.cancelar(aula.minhaReserva.id);
    }
  }
}

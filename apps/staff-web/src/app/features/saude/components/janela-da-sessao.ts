import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { KeyboardSafe } from '@gymos/shared-forms';
import { Badge, Button, Modal, Select, type SelectOption, Skeleton } from '@gymos/ui';
import type { HorarioDaSessao, ProfessorDoPersonal, SessaoAberta } from '../models/personal';
import { ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import { quandoDaSessao, SITUACAO_DA_SESSAO, sessoesRestantes } from '../utils/personal';

type Etapa = 'ver' | 'remarcar' | 'cancelar';

/** "Abrir" (tela sem referência): a sessão, o pacote e o que dá para fazer com ela. */
@Component({
  selector: 'app-janela-da-sessao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Badge, Button, Modal, Select, Skeleton],
  styles: [ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES],
  template: `
    <ui-modal [heading]="titulo()" [open]="aberta()" (openChange)="aoMudar($event)">
      @if (sessao(); as atual) {
        <dl>
          <dt>Quando</dt>
          <dd>{{ quando() }} ({{ atual.duracaoMinutos }} min)</dd>
          <dt>Professor</dt>
          <dd>{{ atual.professorNome }}</dd>
          <dt>Situação</dt>
          <dd>
            <ui-badge [variant]="situacao().tom">{{ situacao().texto }}</ui-badge>
          </dd>
          <dt>Pacote</dt>
          <dd>
            {{ atual.pacoteSessoes }} sessões, {{ restantes() }}
            <span class="nota">Vale até {{ validade() }}</span>
          </dd>
        </dl>
        @if (etapa() === 'remarcar') {
          <form class="campos" novalidate appKeyboardSafe (submit)="gravarHorario($event)">
            <div class="rotulado">
              <span class="rotulo">Professor</span>
              <ui-select
                ariaLabel="Professor"
                placeholder="Escolha"
                [options]="opcoes()"
                [(value)]="professorId"
              />
            </div>
            <div class="rotulado">
              <label for="remarcar-sessao-data">Novo dia</label>
              <input
                id="remarcar-sessao-data"
                class="campo"
                type="date"
                enterkeyhint="next"
                [min]="hoje()"
                [max]="atual.pacoteVenceEm"
                [value]="data()"
                (input)="data.set(valorDe($event))"
              />
            </div>
            <div class="rotulado">
              <label for="remarcar-sessao-horario">Novo horário</label>
              <input
                id="remarcar-sessao-horario"
                class="campo"
                type="time"
                enterkeyhint="done"
                [value]="horario()"
                (input)="horario.set(valorDe($event))"
              />
            </div>
            <p class="nota">O aluno e o professor recebem um aviso com o novo horário.</p>
          </form>
        }
        @if (etapa() === 'cancelar') {
          <p class="nota">Cancelar pela equipe devolve a sessão ao pacote.</p>
        }
      } @else if (!erro()) {
        <div aria-busy="true"><ui-skeleton height="160px" /></div>
      }
      @if (aviso() ?? erro(); as mensagem) {
        <p class="erro" role="alert">{{ mensagem }}</p>
      }

      <ng-container footer>
        @if (sessao(); as atual) {
          @switch (etapa()) {
            @case ('remarcar') {
              <ui-button variant="outline" (click)="irPara('ver')">Voltar</ui-button>
              <ui-button variant="accent" [loading]="ocupado()" (click)="gravarHorario()">
                Salvar horário
              </ui-button>
            }
            @case ('cancelar') {
              <ui-button variant="outline" (click)="irPara('ver')">Voltar</ui-button>
              <ui-button variant="danger" [loading]="ocupado()" (click)="cancelar.emit()">
                Confirmar cancelamento
              </ui-button>
            }
            @default {
              @if (podeEditar() && atual.podeCancelar) {
                <ui-button variant="outline" (click)="irPara('cancelar')">
                  Cancelar sessão
                </ui-button>
              }
              @if (podeEditar() && atual.podeRemarcar) {
                <ui-button variant="outline" (click)="irPara('remarcar')">Remarcar</ui-button>
              }
              @if (podeEditar() && atual.podeConfirmar) {
                <ui-button variant="outline" [loading]="ocupado()" (click)="confirmar.emit()">
                  Confirmar
                </ui-button>
              }
              @if (podeEditar() && atual.podeRegistrarPresenca) {
                <ui-button variant="accent" [loading]="ocupado()" (click)="presenca.emit()">
                  Registrar presença
                </ui-button>
              }
            }
          }
        }
      </ng-container>
    </ui-modal>
  `,
})
export class JanelaDaSessao {
  readonly aberta = input(false);
  readonly sessao = input<SessaoAberta | null>(null);
  readonly hoje = input('');
  readonly professores = input<readonly ProfessorDoPersonal[]>([]);
  readonly podeEditar = input(false);
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);

  readonly confirmar = output<void>();
  readonly presenca = output<void>();
  readonly cancelar = output<void>();
  readonly remarcar = output<HorarioDaSessao>();
  readonly fechar = output<void>();

  protected readonly etapa = signal<Etapa>('ver');
  protected readonly professorId = signal('');
  protected readonly data = signal('');
  protected readonly horario = signal('');
  protected readonly aviso = signal<string | null>(null);

  protected readonly opcoes = computed<SelectOption[]>(() =>
    this.professores().map(({ id, nome }) => ({ value: id, label: nome })),
  );
  protected readonly titulo = computed(() => this.sessao()?.alunoNome ?? 'Sessão');
  protected readonly quando = computed(() => {
    const atual = this.sessao();
    return atual ? quandoDaSessao(atual, this.hoje()) : '';
  });
  protected readonly situacao = computed(
    () => SITUACAO_DA_SESSAO[this.sessao()?.situacao ?? 'confirmada'],
  );
  protected readonly restantes = computed(() =>
    sessoesRestantes(this.sessao()?.pacoteRestantes ?? 0),
  );
  protected readonly validade = computed(() =>
    (this.sessao()?.pacoteVenceEm ?? '').split('-').reverse().join('/'),
  );

  constructor() {
    // Outra sessão, ou a mesma depois de uma mudança, volta ao resumo.
    effect(() => {
      this.sessao();
      this.aberta();
      untracked(() => this.irPara('ver'));
    });
  }

  protected irPara(etapa: Etapa): void {
    const atual = this.sessao();
    this.etapa.set(etapa);
    this.aviso.set(null);
    // Remarcar começa do horário e do professor de agora.
    this.professorId.set(atual?.professorId ?? '');
    this.data.set(atual?.data ?? '');
    this.horario.set(atual?.horario ?? '');
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected gravarHorario(evento?: Event): void {
    evento?.preventDefault();
    if (!this.professorId() || !this.data() || !this.horario()) {
      this.aviso.set('Escolha o professor, o novo dia e o horário.');
      return;
    }
    const atual = this.sessao();
    if (
      atual &&
      atual.professorId === this.professorId() &&
      atual.data === this.data() &&
      atual.horario === this.horario()
    ) {
      this.aviso.set('Escolha um dia ou horário diferente do atual.');
      return;
    }
    this.aviso.set(null);
    this.remarcar.emit({
      professorId: this.professorId(),
      data: this.data(),
      horario: this.horario(),
    });
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }
}

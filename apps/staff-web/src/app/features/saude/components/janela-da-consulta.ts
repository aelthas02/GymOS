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
import type { ConsultaAberta, HorarioDaConsulta, PagamentoDeConsulta } from '../models/nutricao';
import { ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import {
  horaDaConsulta,
  lerCentavos,
  NOME_DO_TIPO,
  quandoDaConsulta,
  reais,
  SITUACAO_DA_CONSULTA,
} from '../utils/nutricao';

type Forma = PagamentoDeConsulta['forma'];
type Etapa = 'ver' | 'remarcar' | 'receber' | 'cancelar';

const FORMAS: readonly SelectOption[] = [
  { value: 'pix', label: 'PIX' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'cartao_debito', label: 'Cartão de débito' },
  { value: 'cartao_credito', label: 'Cartão de crédito' },
];

/** "Abrir" (tela sem referência): a consulta e o que dá para fazer com ela. */
@Component({
  selector: 'app-janela-da-consulta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Badge, Button, Modal, Select, Skeleton],
  styles: [ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES],
  template: `
    <ui-modal [heading]="titulo()" [open]="aberta()" (openChange)="aoMudar($event)">
      @if (consulta(); as atual) {
        <dl>
          <dt>Quando</dt>
          <dd>{{ quando() }}</dd>
          <dt>Tipo</dt>
          <dd>{{ tipo() }}</dd>
          <dt>Situação</dt>
          <dd>
            <ui-badge [variant]="situacao().tom">{{ situacao().texto }}</ui-badge>
            @if (atual.faltaNoCancelamento) {
              <span class="nota">Cancelada fora do prazo: conta como falta.</span>
            }
          </dd>
          <dt>Nutricionista</dt>
          <dd>{{ atual.profissionalNome }}</dd>
          <dt>Pagamento</dt>
          <dd>{{ pagamento() }}</dd>
        </dl>

        @if (etapa() === 'remarcar') {
          <form class="campos" novalidate appKeyboardSafe (submit)="gravarHorario($event)">
            <div class="rotulado">
              <label for="remarcar-data">Novo dia</label>
              <input
                id="remarcar-data"
                class="campo"
                type="date"
                enterkeyhint="next"
                [min]="hoje()"
                [value]="data()"
                (input)="escolherData($event)"
              />
            </div>
            <div class="rotulado">
              <span class="rotulo">Novo horário</span>
              <ui-select
                ariaLabel="Novo horário"
                placeholder="Escolha"
                [options]="opcoes()"
                [(value)]="horario"
              />
            </div>
          </form>
        }
        @if (etapa() === 'receber') {
          <form class="campos" novalidate appKeyboardSafe (submit)="gravarPagamento($event)">
            <div class="rotulado">
              <label for="consulta-valor">Valor (R$)</label>
              <input
                id="consulta-valor"
                class="campo"
                inputmode="decimal"
                autocomplete="off"
                enterkeyhint="done"
                maxlength="9"
                [value]="valor()"
                (input)="digitarValor($event)"
              />
            </div>
            <div class="rotulado">
              <span class="rotulo">Forma de pagamento</span>
              <ui-select ariaLabel="Forma de pagamento" [options]="formas" [(value)]="forma" />
            </div>
          </form>
        }
        @if (etapa() === 'cancelar') {
          <p class="nota">Cancelar libera o horário. O cancelamento pela equipe não gera falta.</p>
        }
      } @else if (!erro()) {
        <div aria-busy="true"><ui-skeleton height="180px" /></div>
      }
      @if (aviso() ?? erro(); as mensagem) {
        <p class="erro" role="alert">{{ mensagem }}</p>
      }

      <ng-container footer>
        @if (consulta(); as atual) {
          @switch (etapa()) {
            @case ('remarcar') {
              <ui-button variant="outline" (click)="irPara('ver')">Voltar</ui-button>
              <ui-button variant="accent" [loading]="ocupado()" (click)="gravarHorario()">
                Salvar horário
              </ui-button>
            }
            @case ('receber') {
              <ui-button variant="outline" (click)="irPara('ver')">Voltar</ui-button>
              <ui-button variant="accent" [loading]="ocupado()" (click)="gravarPagamento()">
                Registrar pagamento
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
                  Cancelar consulta
                </ui-button>
              }
              @if (podeEditar() && atual.podeRemarcar) {
                <ui-button variant="outline" (click)="irPara('remarcar')">Remarcar</ui-button>
              }
              @if (podeReceber() && atual.podeCobrar) {
                <ui-button variant="outline" (click)="irPara('receber')">
                  Receber pagamento
                </ui-button>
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
export class JanelaDaConsulta {
  readonly aberta = input(false);
  readonly consulta = input<ConsultaAberta | null>(null);
  readonly hoje = input('');
  readonly horarios = input<readonly string[]>([]);
  readonly podeEditar = input(false);
  readonly podeReceber = input(false);
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);

  readonly buscarHorarios = output<string>();
  readonly confirmar = output<void>();
  readonly presenca = output<void>();
  readonly cancelar = output<void>();
  readonly remarcar = output<HorarioDaConsulta>();
  readonly receber = output<PagamentoDeConsulta>();
  readonly fechar = output<void>();

  protected readonly formas = FORMAS;
  protected readonly etapa = signal<Etapa>('ver');
  protected readonly data = signal('');
  protected readonly horario = signal('');
  protected readonly valor = signal('');
  protected readonly forma = signal('pix');
  protected readonly aviso = signal<string | null>(null);

  protected readonly titulo = computed(() => this.consulta()?.alunoNome ?? 'Consulta');
  protected readonly quando = computed(() => {
    const atual = this.consulta();
    return atual ? quandoDaConsulta(atual) : '';
  });
  protected readonly tipo = computed(() => NOME_DO_TIPO[this.consulta()?.tipo ?? 'retorno']);
  protected readonly situacao = computed(
    () => SITUACAO_DA_CONSULTA[this.consulta()?.situacao ?? 'confirmada'],
  );
  protected readonly pagamento = computed(() => {
    const pagamento = this.consulta()?.pagamento;
    if (!pagamento) {
      return 'Não registrado';
    }
    return `${reais(pagamento.valorCentavos)}${pagamento.estornado ? ' (estornado)' : ''}`;
  });
  protected readonly opcoes = computed<SelectOption[]>(() =>
    this.horarios().map((horario) => ({ value: horario, label: horaDaConsulta(horario) })),
  );

  constructor() {
    // Outra consulta, ou a mesma depois de uma mudança, volta ao resumo.
    effect(() => {
      this.consulta();
      this.aberta();
      untracked(() => this.irPara('ver'));
    });
  }

  protected irPara(etapa: Etapa): void {
    this.etapa.set(etapa);
    this.aviso.set(null);
    this.data.set('');
    this.horario.set('');
    this.valor.set('');
    this.forma.set('pix');
  }

  protected escolherData(evento: Event): void {
    const data = (evento.target as HTMLInputElement).value;
    this.data.set(data);
    this.horario.set('');
    this.buscarHorarios.emit(data);
  }

  protected digitarValor(evento: Event): void {
    this.valor.set((evento.target as HTMLInputElement).value);
  }

  protected gravarHorario(evento?: Event): void {
    evento?.preventDefault();
    if (!this.data() || !this.horario()) {
      this.aviso.set('Escolha o novo dia e o horário.');
      return;
    }
    this.aviso.set(null);
    this.remarcar.emit({ data: this.data(), horario: this.horario() });
  }

  protected gravarPagamento(evento?: Event): void {
    evento?.preventDefault();
    const valorCentavos = lerCentavos(this.valor());
    if (!valorCentavos) {
      this.aviso.set('Informe o valor recebido.');
      return;
    }
    this.aviso.set(null);
    this.receber.emit({ valorCentavos, forma: this.forma() as Forma });
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }
}

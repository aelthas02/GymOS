import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { Modal } from '@gymos/ui';
import { firstValueFrom, type Observable } from 'rxjs';
import { diaEmSaoPaulo, horaCurta } from '../../../core/datas';
import { mensagemDaRecusa } from '../../../core/mensagem-da-api';

/**
 * Agendar (sem `consulta`) ou remarcar e cancelar a próxima consulta (T30b). Horários livres e
 * prazos vêm da API.
 */
@Component({
  selector: 'app-janela-da-consulta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal],
  styles: `
    .horarios {
      flex-wrap: wrap;
    }
  `,
  template: `
    <ui-modal
      [open]="true"
      (openChange)="fechar.emit()"
      [heading]="consulta() ? 'Remarcar consulta' : 'Agendar consulta'"
    >
      <div class="pilha">
        @if (!consulta() || consulta()?.podeRemarcar) {
          <label for="dia-da-consulta">Dia</label>
          <input
            #dia
            id="dia-da-consulta"
            class="campo"
            type="date"
            [min]="hoje"
            (change)="escolherDia(dia.value)"
          />
          @if (horarios(); as livres) {
            @if (livres.length) {
              <div class="chips horarios" role="group" aria-label="Horários livres">
                @for (horario of livres; track horario) {
                  <button
                    type="button"
                    class="chip"
                    [disabled]="ocupado()"
                    (click)="salvar(horario)"
                  >
                    {{ horaCurta(horario) }}
                  </button>
                }
              </div>
              <p class="recado apagado">Toque no horário para confirmar.</p>
            } @else {
              <p class="recado">Nenhum horário livre neste dia.</p>
            }
          }
        } @else {
          <p class="recado">O prazo para remarcar esta consulta já passou.</p>
        }
        @if (erro()) {
          <p class="recado recado--erro" role="alert">{{ erro() }}</p>
        }
        @if (consulta(); as atual) {
          @if (cancelando()) {
            @if (atual.cancelamentoGeraFalta) {
              <p class="recado recado--erro">Cancelar agora conta como falta.</p>
            }
            <button
              type="button"
              class="botao botao--escuro"
              [disabled]="ocupado()"
              (click)="cancelar(atual.id)"
            >
              Confirmar cancelamento
            </button>
          } @else {
            <button type="button" class="botao" (click)="cancelando.set(true)">
              Cancelar consulta
            </button>
          }
        }
      </div>
    </ui-modal>
  `,
})
export class JanelaDaConsulta {
  private readonly api = inject(CLIENTE_DA_API);
  readonly consulta = input<Schemas['ConsultaNoAppDto'] | null>(null);
  readonly fechar = output<void>();
  /** O texto do que foi feito, para a tela avisar e recarregar. */
  readonly feito = output<string>();

  protected readonly hoje = diaEmSaoPaulo(new Date());
  protected readonly horaCurta = horaCurta;
  protected readonly horarios = signal<string[] | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly cancelando = signal(false);
  protected readonly erro = signal<string | null>(null);
  private data = '';

  protected async escolherDia(data: string): Promise<void> {
    this.data = data;
    this.horarios.set(null);
    this.erro.set(null);
    if (!data) {
      return;
    }
    try {
      const { horarios } = await firstValueFrom(
        this.api.get('/api/app/saude/consultas/horarios', { consulta: { data } }),
      );
      if (data === this.data) {
        this.horarios.set(horarios);
      }
    } catch (erro) {
      this.erro.set(mensagemDaRecusa(erro));
    }
  }

  protected salvar(horario: string): Promise<void> {
    const corpo = { data: this.data, horario };
    const atual = this.consulta();
    const pedido: Observable<unknown> = atual
      ? this.api.put('/api/app/saude/consultas/{id}', corpo, { caminho: { id: atual.id } })
      : this.api.post('/api/app/saude/consultas', corpo);
    return this.executar(pedido, () =>
      atual ? 'Consulta remarcada.' : 'Consulta agendada. Aguarde a confirmação da equipe.',
    );
  }

  protected cancelar(id: string): Promise<void> {
    return this.executar(
      this.api.delete('/api/app/saude/consultas/{id}', { caminho: { id } }),
      (resposta) =>
        (resposta as Schemas['CancelamentoDaConsultaDto']).geraFalta
          ? 'Consulta cancelada fora do prazo: contou como falta.'
          : 'Consulta cancelada.',
    );
  }

  private async executar(
    pedido: Observable<unknown>,
    recado: (resposta: unknown) => string,
  ): Promise<void> {
    if (this.ocupado()) {
      return;
    }
    this.ocupado.set(true);
    this.erro.set(null);
    try {
      // `defaultValue`: o PUT responde 204, sem corpo.
      const resposta = await firstValueFrom(pedido, { defaultValue: null });
      this.feito.emit(recado(resposta));
    } catch (erro) {
      this.erro.set(mensagemDaRecusa(erro));
    } finally {
      this.ocupado.set(false);
    }
  }
}

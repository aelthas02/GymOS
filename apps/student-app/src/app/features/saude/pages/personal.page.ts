import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { EmptyState, Modal } from '@gymos/ui';
import { firstValueFrom } from 'rxjs';
import { Tela } from '../../../core/componentes/tela';
import { diaCompleto, diaEmSaoPaulo } from '../../../core/datas';
import { mensagemDaRecusa } from '../../../core/mensagem-da-api';
import { criarRecurso } from '../../../core/recurso';
import { quandoEOHorario } from '../data-access/horarios';

type Sessao = Schemas['SessaoNoAppDto'];

/** Personal trainer (T30c), sem tela de referência. Saldo e prazos vêm da API. */
@Component({
  selector: 'app-personal-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Modal, Tela],
  styles: `
    li {
      padding: 12px 0;
    }
    .destaque {
      margin: 4px 0 8px;
    }
    .nome {
      font-size: 16px;
      line-height: 24px;
      font-weight: var(--font-weight-bold);
    }
    .pagar {
      margin-top: 8px;
    }
    label {
      margin-bottom: -4px;
      font-size: 14px;
      font-weight: var(--font-weight-semibold);
    }
  `,
  template: `
    <app-tela
      titulo="Personal trainer"
      voltar="/mais"
      sobretitulo="Saúde"
      [estado]="recurso.estado()"
      (tentar)="recurso.carregar()"
    >
      @if (recado(); as aviso) {
        <p class="cartao recado" [class.recado--erro]="aviso.erro" role="status">
          {{ aviso.texto }}
        </p>
      }

      @if (recurso.dados(); as dados) {
        <section class="cartao" aria-label="Pacotes">
          <div class="rotulo">Pacotes</div>
          <div class="destaque">
            {{ dados.sessoesRestantes }}
            {{ dados.sessoesRestantes === 1 ? 'sessão restante' : 'sessões restantes' }}
          </div>
          <ul class="itens">
            @for (pacote of dados.pacotes; track pacote.id) {
              <li>
                <div class="nome">{{ pacote.restantes }} de {{ pacote.sessoes }} sessões</div>
                <div class="apagado">
                  @if (pacote.aguardandoPagamento) {
                    Aguardando pagamento
                  } @else {
                    Vale até {{ diaCompleto(pacote.venceEm) }}
                  }
                </div>
                @if (pacote.pagamento?.pixCopiaECola; as pix) {
                  <button type="button" class="botao pagar" (click)="copiar(pix)">
                    {{ copiado() ? 'Copiado' : 'Copiar PIX' }}
                  </button>
                }
                @if (pacote.pagamento?.url; as url) {
                  <a class="botao pagar" [href]="url" target="_blank" rel="noopener">
                    Abrir página de pagamento
                  </a>
                }
              </li>
            } @empty {
              <li class="apagado">Compre um pacote na recepção.</li>
            }
          </ul>
        </section>

        <section class="cartao" aria-label="Próximas sessões">
          <div class="rotulo">Próximas sessões</div>
          <ul class="itens">
            @for (sessao of dados.proximas; track sessao.id) {
              <li class="linha">
                <div>
                  <div class="nome">{{ quando(sessao) }}</div>
                  <div class="apagado">
                    {{ sessao.professorNome }}
                    @if (sessao.situacao === 'aguardando') {
                      , aguardando confirmação
                    }
                  </div>
                </div>
                <button type="button" class="botao" (click)="cancelando.set(sessao)">
                  Cancelar
                </button>
              </li>
            } @empty {
              <li>
                <ui-empty-state heading="Nenhuma sessão marcada" description="Agende abaixo." />
              </li>
            }
          </ul>
        </section>

        @if (dados.sessoesRestantes > 0) {
          <form
            class="cartao pilha"
            aria-label="Agendar sessão"
            (submit)="agendar($event, professor.value, dia.value, horario.value)"
          >
            <div class="rotulo">Agendar sessão</div>
            <label for="professor">Professor</label>
            <select #professor id="professor" class="campo" required>
              @for (item of dados.professores; track item.id) {
                <option [value]="item.id">{{ item.nome }}</option>
              }
            </select>
            <label for="dia">Dia</label>
            <input #dia id="dia" class="campo" type="date" required [min]="hoje" />
            <label for="horario">Horário</label>
            <input #horario id="horario" class="campo" type="time" required />
            <p class="recado apagado">
              Cada sessão dura {{ dados.duracaoMinutos }} minutos. Cancele até
              {{ dados.cancelamentoSemPerderHoras }} horas antes para não perder a sessão.
            </p>
            <button type="submit" class="botao botao--escuro" [disabled]="ocupado()">
              Agendar
            </button>
          </form>
        }
      }
    </app-tela>

    @if (cancelando(); as sessao) {
      <ui-modal [open]="true" (openChange)="cancelando.set(null)" heading="Cancelar sessão">
        <div class="pilha">
          <p class="recado">{{ quando(sessao) }}, com {{ sessao.professorNome }}.</p>
          @if (!sessao.cancelamentoDevolveASessao) {
            <p class="recado recado--erro">
              O prazo passou: se cancelar agora, a sessão é descontada do pacote.
            </p>
          }
          <button type="button" class="botao botao--escuro" (click)="cancelar(sessao.id)">
            Confirmar cancelamento
          </button>
          <button type="button" class="botao" (click)="cancelando.set(null)">Voltar</button>
        </div>
      </ui-modal>
    }
  `,
})
export class PersonalPage implements OnInit {
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly recurso = criarRecurso(() => this.api.get('/api/app/saude/personal'));
  protected readonly hoje = diaEmSaoPaulo(new Date());
  protected readonly diaCompleto = diaCompleto;
  protected readonly ocupado = signal(false);
  protected readonly copiado = signal(false);
  protected readonly cancelando = signal<Sessao | null>(null);
  protected readonly recado = signal<{ texto: string; erro: boolean } | null>(null);

  ngOnInit(): void {
    void this.recurso.carregar();
  }

  protected quando(sessao: Sessao): string {
    const texto = quandoEOHorario(sessao.data, sessao.horario, new Date());
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  protected agendar(evento: Event, professorId: string, data: string, horario: string) {
    evento.preventDefault();
    return this.executar(async () => {
      await firstValueFrom(
        this.api.post('/api/app/saude/personal/sessoes', { professorId, data, horario }),
      );
      return 'Sessão agendada. Aguarde a confirmação da equipe.';
    });
  }

  protected cancelar(id: string): Promise<void> {
    this.cancelando.set(null);
    return this.executar(async () => {
      const { sessaoDevolvida } = await firstValueFrom(
        this.api.delete('/api/app/saude/personal/sessoes/{id}', { caminho: { id } }),
      );
      return sessaoDevolvida
        ? 'Sessão cancelada e devolvida ao pacote.'
        : 'Sessão cancelada fora do prazo: foi descontada do pacote.';
    });
  }

  protected async copiar(texto: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set(true);
    } catch {
      this.recado.set({ texto: 'Não foi possível copiar. Fale com a recepção.', erro: true });
    }
  }

  private async executar(acao: () => Promise<string>): Promise<void> {
    if (this.ocupado()) {
      return;
    }
    this.ocupado.set(true);
    this.recado.set(null);
    try {
      this.recado.set({ texto: await acao(), erro: false });
    } catch (erro) {
      this.recado.set({ texto: mensagemDaRecusa(erro), erro: true });
    } finally {
      await this.recurso.carregar();
      this.ocupado.set(false);
    }
  }
}

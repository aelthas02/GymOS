import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { EmptyState, Modal } from '@gymos/ui';
import { firstValueFrom } from 'rxjs';
import { CartaoDeCredito, type EscolhaDoCartao } from '../../../core/componentes/cartao-de-credito';
import { Tela } from '../../../core/componentes/tela';
import { reais } from '../../../core/dinheiro';
import { diaCompleto, diaEmSaoPaulo } from '../../../core/datas';
import { mensagemDaRecusa } from '../../../core/mensagem-da-api';
import { criarRecurso } from '../../../core/recurso';
import { quandoEOHorario } from '../data-access/horarios';

type Sessao = Schemas['SessaoNoAppDto'];
type Pacote = Schemas['PacoteNoAppDto'];

/** Personal trainer (T30c), sem tela de referência. Saldo e prazos vêm da API. */
@Component({
  selector: 'app-personal-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CartaoDeCredito, EmptyState, Modal, Tela],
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
    .acoes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: flex-end;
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
                @if (pacote.aguardandoPagamento) {
                  <button
                    type="button"
                    class="botao botao--escuro pagar"
                    (click)="recado.set(null); pagandoComCartao.set(pacote)"
                  >
                    Pagar {{ reais(pacote.valorCentavos) }} com cartão
                  </button>
                }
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
                <div class="acoes">
                  @if (sessao.podeRemarcar) {
                    <button type="button" class="botao" (click)="remarcando.set(sessao)">
                      Remarcar
                    </button>
                  }
                  <button type="button" class="botao" (click)="cancelando.set(sessao)">
                    Cancelar
                  </button>
                </div>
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

    @if (remarcando(); as sessao) {
      <ui-modal [open]="true" (openChange)="remarcando.set(null)" heading="Remarcar sessão">
        <form
          class="pilha"
          aria-label="Remarcar sessão"
          (submit)="
            remarcar($event, sessao.id, novoProfessor.value, novoDia.value, novoHorario.value)
          "
        >
          <p class="recado">Hoje: {{ quando(sessao) }}, com {{ sessao.professorNome }}.</p>
          <label for="novo-professor">Professor</label>
          <select #novoProfessor id="novo-professor" class="campo" required>
            @for (item of recurso.dados()?.professores ?? []; track item.id) {
              <option [value]="item.id" [selected]="item.id === sessao.professorId">
                {{ item.nome }}
              </option>
            }
          </select>
          <label for="novo-dia">Novo dia</label>
          <input
            #novoDia
            id="novo-dia"
            class="campo"
            type="date"
            required
            [min]="hoje"
            [value]="sessao.data"
          />
          <label for="novo-horario">Novo horário</label>
          <input
            #novoHorario
            id="novo-horario"
            class="campo"
            type="time"
            required
            [value]="sessao.horario"
          />
          <p class="recado apagado">
            O pedido volta a aguardar a confirmação da equipe. O professor recebe um aviso.
          </p>
          <button type="submit" class="botao botao--escuro" [disabled]="ocupado()">Remarcar</button>
          <button type="button" class="botao" (click)="remarcando.set(null)">Voltar</button>
        </form>
      </ui-modal>
    }

    @if (pagandoComCartao(); as pacote) {
      <ui-modal [open]="true" (openChange)="pagandoComCartao.set(null)" heading="Pagar com cartão">
        <div class="pilha">
          <p class="recado">
            Pacote de {{ pacote.sessoes }} sessões: {{ reais(pacote.valorCentavos) }}.
          </p>
          <app-cartao-de-credito
            [acao]="'Pagar ' + reais(pacote.valorCentavos)"
            [valorCentavos]="pacote.valorCentavos"
            [parcelasMax]="pacote.parcelasNoCartao"
            [pausado]="ocupado()"
            (confirmar)="pagarComCartao(pacote.id, $event)"
          />
          @if (recado()?.erro) {
            <p class="recado recado--erro" role="alert">{{ recado()?.texto }}</p>
          }
        </div>
      </ui-modal>
    }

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
  protected readonly reais = reais;
  protected readonly pagandoComCartao = signal<Pacote | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly copiado = signal(false);
  protected readonly cancelando = signal<Sessao | null>(null);
  protected readonly remarcando = signal<Sessao | null>(null);
  /** `/personal?remarcar=<id>` (atalho da Saúde) abre a janela da sessão. */
  private readonly pedidoDeRemarcar = inject(ActivatedRoute).snapshot.queryParamMap.get('remarcar');
  protected readonly recado = signal<{ texto: string; erro: boolean } | null>(null);

  async ngOnInit(): Promise<void> {
    await this.recurso.carregar();
    const sessao = this.recurso
      .dados()
      ?.proximas.find((item) => item.id === this.pedidoDeRemarcar && item.podeRemarcar);
    if (sessao) {
      this.remarcando.set(sessao);
    }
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

  protected remarcar(
    evento: Event,
    id: string,
    professorId: string,
    data: string,
    horario: string,
  ): Promise<void> {
    evento.preventDefault();
    this.remarcando.set(null);
    return this.executar(async () => {
      await firstValueFrom(
        this.api.patch(
          '/api/app/saude/personal/sessoes/{id}',
          { professorId, data, horario },
          { caminho: { id } },
        ),
      );
      return 'Sessão remarcada. Aguarde a confirmação da equipe.';
    });
  }

  protected async pagarComCartao(id: string, escolha: EscolhaDoCartao): Promise<void> {
    await this.executar(async () => {
      await firstValueFrom(
        this.api.post(
          '/api/app/saude/personal/pacotes/{id}/cartao',
          { cartaoId: escolha.cartaoId, parcelas: escolha.parcelas },
          { caminho: { id } },
        ),
      );
      return `Pacote pago no cartão final ${escolha.final}. Já pode agendar as sessões.`;
    });
    if (!this.recado()?.erro) {
      this.pagandoComCartao.set(null);
    }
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

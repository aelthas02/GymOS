import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { forkJoin } from 'rxjs';
import { type ConfiguracaoDeTutorial, Sparkline } from '@gymos/ui';
import { AoAparecer } from '../../../core/animacoes/ao-aparecer';
import { Tela } from '../../../core/componentes/tela';
import { diaEMes } from '../../../core/datas';
import { criarRecurso } from '../../../core/recurso';
import { JanelaDaConsulta } from '../components/janela-da-consulta';
import { quandoEOHorario } from '../data-access/horarios';

interface Medida {
  rotulo: string;
  valor: string;
  variacao: string | null;
  boa: boolean;
}

const decimos = (valor: number): string =>
  (valor / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** `melhora`: o sinal da variação que conta como avanço. */
function medida(
  rotulo: string,
  unidade: string,
  valor: number | null,
  variacao: number | null,
  melhora: 1 | -1,
): Medida | null {
  if (valor === null) {
    return null;
  }
  return {
    rotulo,
    valor: `${decimos(valor)}${unidade}`,
    variacao: variacao ? `${variacao > 0 ? '+' : ''}${decimos(variacao)}${unidade}` : null,
    boa: (variacao ?? 0) * melhora > 0,
  };
}

function medidasDa(avaliacao: Schemas['AvaliacaoNoAppDto']): Medida[] {
  const { variacoes } = avaliacao;
  return [
    medida('Peso', ' kg', avaliacao.pesoDecimos, variacoes.pesoDecimos, -1),
    medida('Gordura', '%', avaliacao.gorduraDecimos, variacoes.gorduraDecimos, -1),
    medida('Massa magra', ' kg', avaliacao.massaMagraDecimos, variacoes.massaMagraDecimos, 1),
  ].filter((item) => item !== null);
}

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'consulta', numero: 1, texto: 'Marque ou remarque a consulta' },
    { alvo: 'avaliacao', numero: 2, texto: 'Sua última medição' },
    { alvo: 'personal', numero: 3, texto: 'Sessões que restam' },
  ],
};

@Component({
  selector: 'app-saude-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Sparkline, Tela, JanelaDaConsulta, AoAparecer],
  styles: `
    .destaque {
      margin-top: 4px;
    }
    .acoes {
      display: flex;
      gap: 8px;
      margin-top: 12px;
    }
    .acoes .botao {
      flex: 1;
    }
    .data {
      font-size: 12px;
      color: var(--muted);
    }
    .medidas {
      display: flex;
      gap: 8px;
      margin-top: 12px;
    }
    .medidas > div {
      flex: 1;
      min-width: 0;
      padding: 12px 8px;
      border-radius: var(--radius-control);
      background: var(--accent-softer);
    }
    .numero {
      font-size: 20px;
      line-height: 32px;
      font-weight: var(--font-weight-bold);
      white-space: nowrap;
    }
    .medida,
    .variacao {
      font-size: 12px;
      line-height: 16px;
      color: var(--muted);
    }
    .variacao {
      margin-top: 4px;
      font-weight: var(--font-weight-bold);
    }
    .variacao--boa {
      color: var(--badge-ok-fg);
    }
    .grafico {
      margin-top: 12px;
      padding-bottom: 4px;
      --ui-sparkline-altura: 64px;
    }
    ui-sparkline {
      display: block;
    }
    .sessoes {
      margin-top: 4px;
      font-size: 16px;
      line-height: 24px;
      font-weight: var(--font-weight-bold);
    }
  `,
  template: `
    <app-tela
      [tutorial]="tutorial"
      titulo="Saúde"
      voltar="/mais"
      [sino]="true"
      sobretitulo="Acompanhe seus resultados"
      [estado]="recurso.estado()"
      (tentar)="recurso.carregar()"
    >
      @if (recado()) {
        <p class="cartao recado" role="status">{{ recado() }}</p>
      }

      <section class="cartao" aria-label="Próxima consulta" data-tutorial="consulta">
        <div class="rotulo">Próxima consulta</div>
        @if (consulta(); as proxima) {
          <div class="destaque">{{ titulo() }}</div>
          <div class="apagado">
            {{ proxima.profissionalNome }}{{ proxima.sala ? ', ' + proxima.sala : '' }}
            @if (proxima.situacao === 'aguardando') {
              , aguardando confirmação
            }
          </div>
        } @else {
          <div class="destaque">Nenhuma consulta marcada</div>
        }
        <div class="acoes">
          <button type="button" class="botao botao--acento" (click)="abrir('nova')">
            Agendar nova
          </button>
          @if (consulta()) {
            <button type="button" class="botao" (click)="abrir('remarcar')">Remarcar</button>
          }
        </div>
      </section>

      @if (recurso.dados()?.avaliacao?.avaliacao; as avaliacao) {
        <section class="cartao" [attr.aria-label]="tituloDaAvaliacao()" data-tutorial="avaliacao">
          <div class="linha">
            <div class="rotulo">{{ tituloDaAvaliacao() }}</div>
            <span class="data">{{ diaEMes(avaliacao.data) }}</span>
          </div>
          <div class="medidas">
            @for (item of medidas(); track item.rotulo) {
              <div>
                <div class="numero">{{ item.valor }}</div>
                <div class="medida">{{ item.rotulo }}</div>
                @if (item.variacao) {
                  <div class="variacao" [class.variacao--boa]="item.boa">{{ item.variacao }}</div>
                }
              </div>
            }
          </div>
          @if (pesos(); as valores) {
            <div class="grafico">
              <ui-sparkline
                appAoAparecer="desenhar"
                [valores]="valores"
                [bordaABorda]="true"
                [margem]="2.7"
                colunaValor="Peso (kg)"
                resumo="Evolução do peso"
              />
            </div>
          }
        </section>
      }

      @if (recurso.dados()?.personal; as personal) {
        <section class="cartao linha" aria-label="Personal trainer" data-tutorial="personal">
          <div>
            <div class="rotulo">Personal trainer</div>
            <div class="sessoes">
              {{ personal.sessoesRestantes }}
              {{ personal.sessoesRestantes === 1 ? 'sessão restante' : 'sessões restantes' }}
            </div>
            @if (personal.proximas[0]; as proxima) {
              <div class="apagado">Próxima: {{ quandoDaSessao(proxima) }}</div>
            }
          </div>
          @if (personal.proximas[0]?.podeRemarcar) {
            <a
              class="botao"
              routerLink="/personal"
              [queryParams]="{ remarcar: personal.proximas[0]?.id }"
            >
              Remarcar
            </a>
          } @else {
            <a class="botao" routerLink="/personal">Agendar</a>
          }
        </section>
      }
    </app-tela>

    @if (janela(); as modo) {
      <app-janela-da-consulta
        [consulta]="modo === 'remarcar' ? consulta() : null"
        (fechar)="janela.set(null)"
        (feito)="concluir($event)"
      />
    }
  `,
})
export class SaudePage implements OnInit {
  protected readonly tutorial = TUTORIAL;
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly diaEMes = diaEMes;

  protected readonly recurso = criarRecurso(() =>
    forkJoin({
      proxima: this.api.get('/api/app/saude/consultas/proxima'),
      avaliacao: this.api.get('/api/app/saude/avaliacao'),
      personal: this.api.get('/api/app/saude/personal'),
    }),
  );

  protected readonly janela = signal<'nova' | 'remarcar' | null>(null);
  protected readonly recado = signal<string | null>(null);

  protected readonly consulta = computed(() => this.recurso.dados()?.proxima.consulta ?? null);

  protected readonly titulo = computed(() => {
    const consulta = this.consulta();
    return consulta
      ? `Nutricionista, ${quandoEOHorario(consulta.data, consulta.horario, new Date())}`
      : '';
  });

  /** Sem o tipo informado, com composição corporal é a bioimpedância da referência. */
  protected readonly tituloDaAvaliacao = computed(() => {
    const avaliacao = this.recurso.dados()?.avaliacao.avaliacao;
    if (avaliacao?.tipo) {
      return avaliacao.tipo;
    }
    return avaliacao && avaliacao.gorduraDecimos !== null && avaliacao.massaMagraDecimos !== null
      ? 'Bioimpedância'
      : 'Última avaliação';
  });

  /** Peso anterior e atual, em kg. A API não traz a série toda. */
  protected readonly pesos = computed(() => {
    const avaliacao = this.recurso.dados()?.avaliacao.avaliacao;
    const atual = avaliacao?.pesoDecimos ?? null;
    const variacao = avaliacao?.variacoes.pesoDecimos ?? null;
    return atual === null || variacao === null ? null : [(atual - variacao) / 10, atual / 10];
  });

  protected readonly medidas = computed(() => {
    const avaliacao = this.recurso.dados()?.avaliacao.avaliacao;
    return avaliacao ? medidasDa(avaliacao) : [];
  });

  ngOnInit(): void {
    void this.recurso.carregar();
  }

  protected quandoDaSessao(sessao: { data: string; horario: string }): string {
    return quandoEOHorario(sessao.data, sessao.horario, new Date());
  }

  protected abrir(modo: 'nova' | 'remarcar'): void {
    this.recado.set(null);
    this.janela.set(modo);
  }

  protected concluir(texto: string): void {
    this.janela.set(null);
    this.recado.set(texto);
    void this.recurso.carregar();
  }
}

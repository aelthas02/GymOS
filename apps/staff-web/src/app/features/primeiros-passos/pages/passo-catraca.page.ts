import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { Badge, Button, Field, FieldControl, Select } from '@gymos/ui';
import {
  catchError,
  defaultIfEmpty,
  filter,
  forkJoin,
  map,
  type Observable,
  of,
  type Subscription,
  switchMap,
  take,
  tap,
  timer,
} from 'rxjs';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { ESTILOS_DOS_CAMPOS } from '../../configuracoes/components/estilos';
import { Recurso } from '../../configuracoes/data-access/recurso';
import {
  type Agente,
  chaveDosMetodos,
  type Dispositivo,
  metodosDaChave,
  OPCOES_DE_RECONHECIMENTO,
} from '../../configuracoes/utils/apresentacao';
import { MolduraDoPasso } from '../components/moldura-do-passo';
import { AssistenteStore } from '../data-access/assistente.store';
import { type CodigoDePareamento, CodigoEmUso } from '../data-access/codigo-de-pareamento';
import type { Progresso } from '../models/progresso';
import {
  agenteDaAcademia,
  catracaDoAssistente,
  INSTALADOR_DO_AGENTE,
  textoDoResultado,
} from '../utils/catraca';

const PASSO = 4;
const RECONHECIMENTO_PADRAO = 'facial,biometria';
const LOCAL_DA_CATRACA = 'Entrada principal';
const INTERVALO_DA_CONSULTA_MS = 2000;
/** A API expira o teste em 60 s; a folga cobre a última consulta. */
const CONSULTAS_ATE_DESISTIR = 35;

interface Dados {
  readonly progresso: Progresso;
  readonly dispositivos: readonly Dispositivo[];
  readonly agentes: readonly Agente[];
  /** Nulo com o agente já pareado. */
  readonly codigo: CodigoDePareamento | null;
}

/**
 * Passo 4 (`Passo4.html`): a catraca, o código de pareamento e "Testar conexão", todos do domínio
 * de dispositivos (T23b). O teste é assíncrono: o agente responde no próximo batimento.
 */
@Component({
  selector: 'app-passo-catraca-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AssistenteStore],
  imports: [MolduraDoPasso, Field, FieldControl, Select, Badge, Button],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      .catraca {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .campos__reconhecimento {
        flex: 1 1 180px !important;
      }
      .campos__fabricante {
        flex: 1 1 220px !important;
      }
      ui-select {
        min-width: 0;
      }
      /* No protótipo a caixa "Reconhecimento" tem 2px a mais que o campo ao lado. */
      :host ::ng-deep .campos__reconhecimento select {
        height: 46px;
      }
      .agente {
        padding: 16px;
        border: 1px solid var(--border);
        border-radius: 14px;
        background: color-mix(in srgb, var(--page) 55%, var(--surface));
      }
      .agente__titulo {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        justify-content: space-between;
        align-items: center;
        font-size: 15px;
      }
      ol {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: flex;
        gap: 12px;
        align-items: flex-start;
        padding: 10px 0;
        border-top: 1px solid var(--divider);
      }
      .agente__numero {
        display: flex;
        flex: none;
        justify-content: center;
        align-items: center;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        background: var(--divider);
        font-size: 13px;
        font-weight: var(--font-weight-bold);
      }
      .agente__passo {
        font-size: 14px;
        font-weight: var(--font-weight-semibold);
      }
      .agente__detalhe {
        margin-top: 2px;
        color: var(--muted);
        font-size: 13px;
        line-height: 1.4;
      }
      .agente .acoes {
        gap: 8px;
        margin-top: 10px;
      }
      .agente__resultado {
        margin: 10px 0 0;
        font-size: 13px;
      }
      .catraca__nota {
        margin: 0;
        color: var(--muted);
        font-size: 12px;
      }
    `,
  ],
  template: `
    <app-moldura-do-passo
      [passo]="4"
      titulo="Conecte a catraca"
      descricao="Se a academia usa catraca com reconhecimento facial ou biometria, conectamos aqui. Se ainda não tem, pule este passo."
      [estado]="dados.estado()"
      [ocupado]="assistente.ocupado()"
      [erro]="assistente.erro()"
      (continuar)="continuar()"
      (voltar)="assistente.voltar(4)"
      (pular)="pular()"
      (tentarDeNovo)="dados.carregar()"
    >
      <div class="catraca">
        <div class="campos">
          <ui-field class="campos__reconhecimento" label="Reconhecimento">
            <ui-select [options]="reconhecimentos" [(value)]="reconhecimento" />
          </ui-field>
          <ui-field
            class="campos__fabricante"
            label="Fabricante e modelo"
            [error]="erroDoEquipamento() ?? undefined"
          >
            <input
              uiFieldControl
              class="campo"
              maxlength="80"
              autocomplete="off"
              enterkeyhint="done"
              [value]="equipamento()"
              (input)="escreverEquipamento($event)"
            />
          </ui-field>
        </div>
        <div class="agente">
          <div class="agente__titulo">
            <b>Agente local da catraca</b>
            <ui-badge [variant]="conectado() ? 'ok' : 'soon'">
              {{ conectado() ? 'Conectado' : 'Aguardando conexão' }}
            </ui-badge>
          </div>
          <ol>
            <li>
              <span class="agente__numero" aria-hidden="true">1</span>
              <div>
                <div class="agente__passo">Baixe o agente</div>
                <div class="agente__detalhe">
                  Instale no computador da recepção, o que fica perto da catraca.
                </div>
              </div>
            </li>
            <li>
              <span class="agente__numero" aria-hidden="true">2</span>
              <div>
                <div class="agente__passo">Digite o código de pareamento</div>
                <div class="agente__detalhe">
                  @if (codigo(); as gerado) {
                    Código: <b>{{ gerado.codigoFormatado }}</b>, vale por 30 minutos.
                  } @else {
                    O agente já está pareado.
                  }
                </div>
              </div>
            </li>
            <li>
              <span class="agente__numero" aria-hidden="true">3</span>
              <div>
                <div class="agente__passo">Teste a conexão</div>
                <div class="agente__detalhe">Passe o dedo ou o rosto na catraca para conferir.</div>
              </div>
            </li>
          </ol>
          <div class="acoes">
            @if (instalador) {
              <a class="agente__baixar" [href]="instalador">Baixar agente</a>
            }
            <ui-button variant="outline" [loading]="testando()" (click)="testar()">
              Testar conexão
            </ui-button>
          </div>
          @if (resultado()) {
            <p class="agente__resultado" role="status">{{ resultado() }}</p>
          }
        </div>
        <p class="catraca__nota">
          O agente guarda os acessos se a internet cair e envia tudo quando ela voltar.
        </p>
      </div>
    </app-moldura-do-passo>
  `,
})
export class PassoCatracaPage {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly codigos = inject(CodigoEmUso);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly assistente = inject(AssistenteStore);

  protected readonly reconhecimentos = OPCOES_DE_RECONHECIMENTO;
  protected readonly instalador = INSTALADOR_DO_AGENTE;

  protected readonly reconhecimento = signal(RECONHECIMENTO_PADRAO);
  protected readonly equipamento = signal('');
  protected readonly erroDoEquipamento = signal<string | null>(null);
  protected readonly codigo = signal<CodigoDePareamento | null>(null);
  protected readonly testando = signal(false);
  protected readonly resultado = signal<string | null>(null);
  private readonly agentes = signal<readonly Agente[]>([]);
  protected readonly conectado = computed(() => agenteDaAcademia(this.agentes())?.online ?? false);
  private teste: Subscription | null = null;

  protected readonly dados = new Recurso<Dados>(() => this.ler());

  constructor() {
    effect(() => {
      const dados = this.dados.dados();
      if (dados) {
        untracked(() => this.preencher(dados));
      }
    });
    this.dados.carregar();
  }

  protected escreverEquipamento(evento: Event): void {
    this.equipamento.set((evento.target as HTMLInputElement).value);
    this.erroDoEquipamento.set(null);
  }

  /** Relê os agentes, envia o ping ao pareado e consulta até ele responder ou o teste expirar. */
  protected testar(): void {
    this.teste?.unsubscribe();
    this.testando.set(true);
    this.resultado.set('Testando a conexão. O agente responde em até 30 segundos.');
    this.teste = this.lerAgentes()
      .pipe(
        switchMap((agentes) => {
          const agente = agenteDaAcademia(agentes);
          if (!agente) {
            return of(
              'Nenhum agente se conectou ainda. Instale o agente e digite o código de pareamento.',
            );
          }
          return this.api
            .post('/api/agentes-da-catraca/{id}/testes', undefined as never, {
              caminho: { id: agente.id },
            })
            .pipe(
              switchMap(({ comandoId }) =>
                timer(INTERVALO_DA_CONSULTA_MS, INTERVALO_DA_CONSULTA_MS).pipe(
                  take(CONSULTAS_ATE_DESISTIR),
                  switchMap(() =>
                    this.api.get('/api/agentes-da-catraca/testes/{comandoId}', {
                      caminho: { comandoId },
                    }),
                  ),
                ),
              ),
              filter((resultado) => resultado.estado !== 'aguardando'),
              take(1),
              defaultIfEmpty({ estado: 'expirou' as const }),
              // O batimento que respondeu ao ping também atualiza a situação do agente.
              switchMap((resultado) =>
                this.lerAgentes().pipe(
                  catchError(() => of(null)),
                  map(() => textoDoResultado(resultado)),
                ),
              ),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (texto) => {
          this.resultado.set(texto);
          this.testando.set(false);
        },
        error: (falha: unknown) => {
          this.resultado.set(mensagemDaApi(falha, 'Não foi possível testar a conexão.'));
          this.testando.set(false);
        },
      });
  }

  protected continuar(): void {
    const atual = this.dados.dados();
    if (!atual) {
      return;
    }
    if (!this.equipamento().trim()) {
      this.erroDoEquipamento.set('Informe o fabricante e o modelo, ou use "Pular por agora".');
      return;
    }
    this.assistente.executar(
      this.salvarCatraca(atual.progresso).pipe(
        switchMap((dispositivoId) =>
          this.assistente.registrar(atual.progresso, PASSO, 'concluido', { dispositivoId }),
        ),
      ),
      'Não foi possível salvar a catraca.',
      () => this.assistente.avancar(PASSO),
    );
  }

  protected pular(): void {
    const atual = this.dados.dados();
    if (atual) {
      this.assistente.pular(atual.progresso, PASSO);
    }
  }

  private ler(): Observable<Dados> {
    return forkJoin({
      progresso: this.assistente.ler(),
      dispositivos: this.api.get('/api/dispositivos').pipe(map((lista) => lista.itens)),
      agentes: this.api.get('/api/agentes-da-catraca').pipe(map((lista) => lista.itens)),
    }).pipe(
      switchMap((dados) => {
        const codigo$: Observable<CodigoDePareamento | null> = agenteDaAcademia(dados.agentes)
          ? of(null)
          : this.codigos.obter();
        return codigo$.pipe(map((codigo) => ({ ...dados, codigo })));
      }),
    );
  }

  private lerAgentes(): Observable<readonly Agente[]> {
    return this.api.get('/api/agentes-da-catraca').pipe(
      map((lista) => lista.itens),
      tap((agentes) => this.agentes.set(agentes)),
    );
  }

  private preencher({ progresso, dispositivos, agentes, codigo }: Dados): void {
    this.agentes.set(agentes);
    this.codigo.set(codigo);
    const catraca = dispositivos.find((item) => item.id === progresso.dispositivoId);
    if (catraca) {
      this.equipamento.set(catraca.nome);
      this.reconhecimento.set(chaveDosMetodos(catraca.metodos));
    }
  }

  /** Cria a catraca uma vez; depois só atualiza. Os dispositivos são relidos para não duplicar. */
  private salvarCatraca(progresso: Progresso): Observable<string> {
    const nome = this.equipamento().trim();
    const metodos = metodosDaChave(this.reconhecimento());
    const agenteId = agenteDaAcademia(this.agentes())?.id ?? null;
    return this.api.get('/api/dispositivos').pipe(
      switchMap(({ itens }) => {
        const existente = catracaDoAssistente(itens, progresso.dispositivoId, nome);
        if (!existente) {
          return this.api.post('/api/dispositivos', {
            nome,
            tipo: 'catraca',
            local: LOCAL_DA_CATRACA,
            metodos,
            agenteId,
          });
        }
        const { id, tipo, local, unidadeId } = existente;
        return this.api.put(
          '/api/dispositivos/{id}',
          { nome, tipo, local, metodos, unidadeId, agenteId: existente.agenteId ?? agenteId },
          { caminho: { id } },
        );
      }),
      map((salvo) => salvo.id),
    );
  }
}

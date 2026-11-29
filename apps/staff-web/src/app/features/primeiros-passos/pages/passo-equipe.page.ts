import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { Button, Field, FieldControl, Select, type SelectOption, ToastService } from '@gymos/ui';
import { forkJoin, map, type Observable, of, switchMap, tap } from 'rxjs';
import { CHAVE_SEM_ACESSO, type TipoDeAcesso } from '../../../core/tipos-de-acesso/tipo-de-acesso';
import { ESTILOS_DOS_CAMPOS } from '../../configuracoes/components/estilos';
import { Recurso } from '../../configuracoes/data-access/recurso';
import type { Funcionario } from '../../equipe/models/equipe';
import { MolduraDoPasso } from '../components/moldura-do-passo';
import { AssistenteStore } from '../data-access/assistente.store';
import type { Progresso } from '../models/progresso';
import {
  dadosDaPessoa,
  estaEmBranco,
  type LinhaDePessoa,
  linhaDoFuncionario,
  linhaVazia,
  problemaDaPessoa,
} from '../utils/equipe';

const PASSO = 3;
/** O maior tamanho de página que a API de funcionários aceita. */
const LIMITE_DA_EQUIPE = 100;

interface Dados {
  readonly progresso: Progresso;
  readonly tipos: readonly TipoDeAcesso[];
  readonly funcionarios: readonly Funcionario[];
}

type CampoDaPessoa = 'nome' | 'cargo' | 'email';

interface LinhaComProblema extends LinhaDePessoa {
  readonly problema: string | null;
}

/**
 * Passo 3 (`Passo3.html`): cada pessoa vira um Funcionário com tipo de acesso (T26a), que cria o
 * usuário e envia o convite. A API não repete funcionário nem convite para o mesmo e-mail.
 */
@Component({
  selector: 'app-passo-equipe-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AssistenteStore],
  imports: [MolduraDoPasso, Field, FieldControl, Select, Button],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      .pessoa {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: flex-end;
        padding: 14px 0;
        border-top: 1px solid var(--divider);
      }
      .pessoa__nome {
        flex: 1 1 170px;
      }
      .pessoa__cargo {
        flex: 1 1 130px;
      }
      .pessoa__tipo {
        flex: 1 1 140px;
      }
      .pessoa__email {
        flex: 1 1 200px;
      }
      .pessoa ui-select {
        min-width: 0;
      }
      /* No protótipo a caixa "Tipo de acesso" tem 2px a mais que os campos de texto. */
      .pessoa__tipo .campo,
      :host ::ng-deep .pessoa__tipo select {
        height: 46px;
      }
      /* A pessoa já convidada aparece como na tela; os campos só não se editam mais aqui. */
      .pessoa .campo[readonly] {
        background: var(--surface);
      }
      .pessoa__problema {
        flex: 1 1 100%;
        margin: 0;
        color: var(--badge-late-fg);
        font-size: 13px;
      }
      .equipe__acoes {
        padding-top: 14px;
        border-top: 1px solid var(--divider);
      }
      .equipe__nota {
        margin: 14px 0 0;
        color: var(--muted);
        font-size: 12px;
      }
    `,
  ],
  template: `
    <app-moldura-do-passo
      [passo]="3"
      titulo="Convide sua equipe"
      descricao="Cada pessoa recebe um convite por e-mail e cria a própria senha. O que ela pode ver é definido pelo tipo de acesso."
      [estado]="dados.estado()"
      [ocupado]="assistente.ocupado()"
      [erro]="assistente.erro()"
      (continuar)="continuar()"
      (voltar)="assistente.voltar(3)"
      (pular)="pular()"
      (tentarDeNovo)="dados.carregar()"
    >
      @for (linha of linhas(); track linha.chave; let i = $index) {
        <div
          class="pessoa"
          role="group"
          [attr.aria-label]="'Pessoa ' + (i + 1)"
          [attr.title]="linha.funcionarioId ? 'Já cadastrada. Para mudar, use Equipe.' : null"
        >
          <ui-field class="pessoa__nome" label="Nome">
            <input
              uiFieldControl
              class="campo"
              maxlength="120"
              autocomplete="off"
              autocapitalize="words"
              enterkeyhint="next"
              [readonly]="linha.funcionarioId !== null"
              [value]="linha.nome"
              (input)="escrever(linha.chave, 'nome', $event)"
            />
          </ui-field>
          <ui-field class="pessoa__cargo" label="Cargo">
            <input
              uiFieldControl
              class="campo"
              maxlength="80"
              autocomplete="off"
              enterkeyhint="next"
              [readonly]="linha.funcionarioId !== null"
              [value]="linha.cargo"
              (input)="escrever(linha.chave, 'cargo', $event)"
            />
          </ui-field>
          <ui-field class="pessoa__tipo" label="Tipo de acesso">
            @if (linha.funcionarioId) {
              <input uiFieldControl class="campo" readonly [value]="linha.tipoDeAcesso" />
            } @else {
              <ui-select
                placeholder="Escolher"
                [options]="opcoesDeTipo()"
                [value]="linha.tipoDeAcessoId"
                (valueChange)="escolherTipo(linha.chave, $event)"
              />
            }
          </ui-field>
          <ui-field class="pessoa__email" label="E-mail">
            <input
              uiFieldControl
              class="campo"
              type="email"
              inputmode="email"
              maxlength="160"
              autocomplete="off"
              autocapitalize="off"
              enterkeyhint="next"
              [readonly]="linha.funcionarioId !== null"
              [value]="linha.email"
              (input)="escrever(linha.chave, 'email', $event)"
            />
          </ui-field>
          @if (linha.problema) {
            <p class="pessoa__problema" role="alert">{{ linha.problema }}</p>
          }
        </div>
      }
      <div class="equipe__acoes acoes">
        <ui-button variant="outline" (click)="adicionar()">Adicionar pessoa</ui-button>
        <ui-button [disabled]="assistente.ocupado()" (click)="convidar()">
          Convidar por e-mail
        </ui-button>
      </div>
      <p class="equipe__nota">
        Limpeza e manutenção podem ser cadastradas depois, sem acesso ao sistema.
      </p>
    </app-moldura-do-passo>
  `,
})
export class PassoEquipePage {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly toast = inject(ToastService);
  protected readonly assistente = inject(AssistenteStore);

  protected readonly linhas = signal<readonly LinhaComProblema[]>([]);
  protected readonly opcoesDeTipo = signal<readonly SelectOption[]>([]);
  private readonly progresso = signal<Progresso | null>(null);
  private proximaLinha = 0;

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

  protected escrever(chave: string, campo: CampoDaPessoa, evento: Event): void {
    this.alterar(chave, { [campo]: (evento.target as HTMLInputElement).value });
  }

  protected escolherTipo(chave: string, tipoDeAcessoId: string): void {
    this.alterar(chave, { tipoDeAcessoId });
  }

  protected adicionar(): void {
    this.linhas.update((linhas) => [...linhas, this.novaLinha()]);
  }

  protected convidar(): void {
    const progresso = this.progresso();
    if (!progresso || !this.validar()) {
      return;
    }
    if (this.pendentes().length === 0) {
      this.toast.show({
        message: 'Preencha os dados de quem vai receber o convite.',
        tone: 'info',
      });
      return;
    }
    this.assistente.executar(
      this.enviarConvites(progresso).pipe(
        switchMap((funcionarioIds) => this.assistente.gravar(progresso, { funcionarioIds })),
      ),
      'Não foi possível enviar os convites.',
      (gravado) => this.progresso.set(gravado),
    );
  }

  protected continuar(): void {
    const progresso = this.progresso();
    if (!progresso || !this.validar()) {
      return;
    }
    this.assistente.executar(
      this.enviarConvites(progresso).pipe(
        switchMap((funcionarioIds) =>
          this.assistente.registrar(progresso, PASSO, 'concluido', { funcionarioIds }),
        ),
      ),
      'Não foi possível salvar a equipe.',
      () => this.assistente.avancar(PASSO),
    );
  }

  protected pular(): void {
    const progresso = this.progresso();
    if (progresso) {
      this.assistente.pular(progresso, PASSO);
    }
  }

  private ler(): Observable<Dados> {
    return this.assistente.ler().pipe(
      switchMap((progresso) =>
        forkJoin({
          tipos: this.api.get('/api/tipos-de-acesso'),
          funcionarios: progresso.funcionarioIds.length
            ? this.api
                .get('/api/funcionarios', { consulta: { limite: LIMITE_DA_EQUIPE } })
                .pipe(map((pagina) => pagina.itens))
            : of([] as Funcionario[]),
        }).pipe(map((resto) => ({ progresso, ...resto }))),
      ),
    );
  }

  private preencher({ progresso, tipos, funcionarios }: Dados): void {
    this.progresso.set(progresso);
    this.opcoesDeTipo.set(
      tipos
        .filter((tipo) => tipo.chave !== CHAVE_SEM_ACESSO)
        .map((tipo) => ({ value: tipo.id, label: tipo.nome })),
    );
    const salvas = progresso.funcionarioIds.flatMap((id) => {
      const funcionario = funcionarios.find((item) => item.id === id);
      return funcionario ? [{ ...linhaDoFuncionario(funcionario), problema: null }] : [];
    });
    this.linhas.set(salvas.length > 0 ? salvas : [this.novaLinha()]);
  }

  private novaLinha(): LinhaComProblema {
    return { ...linhaVazia(`nova-${++this.proximaLinha}`), problema: null };
  }

  private alterar(chave: string, mudanca: Partial<LinhaDePessoa>): void {
    this.linhas.update((linhas) =>
      linhas.map((linha) =>
        linha.chave === chave ? { ...linha, ...mudanca, problema: null } : linha,
      ),
    );
  }

  private validar(): boolean {
    this.linhas.update((linhas) =>
      linhas.map((linha) => ({ ...linha, problema: problemaDaPessoa(linha) })),
    );
    return this.linhas().every((linha) => !linha.problema);
  }

  private pendentes(): readonly LinhaComProblema[] {
    return this.linhas().filter((linha) => !linha.funcionarioId && !estaEmBranco(linha));
  }

  /** Cadastra e convida quem ainda não foi; devolve os funcionários do passo, sem repetir. */
  private enviarConvites(progresso: Progresso): Observable<string[]> {
    const pendentes = this.pendentes();
    if (pendentes.length === 0) {
      return of(progresso.funcionarioIds);
    }
    return this.api
      .post('/api/funcionarios/convites', { pessoas: pendentes.map(dadosDaPessoa) })
      .pipe(
        tap(({ itens }) => {
          // A resposta vem na ordem das pessoas enviadas.
          const convidadas = new Map(
            pendentes.map((linha, i) => [linha.chave, itens[i]?.funcionario]),
          );
          this.linhas.update((linhas) =>
            linhas.map((linha) => {
              const funcionario = convidadas.get(linha.chave);
              return funcionario
                ? { ...linhaDoFuncionario(funcionario), chave: linha.chave, problema: null }
                : linha;
            }),
          );
          const enviados = itens.filter((item) => item.criado).length;
          this.toast.show({
            message:
              enviados === 0
                ? 'Essas pessoas já estavam na equipe.'
                : enviados === 1
                  ? '1 convite enviado.'
                  : `${enviados} convites enviados.`,
            tone: 'success',
          });
        }),
        map(({ itens }) => [
          ...new Set([...progresso.funcionarioIds, ...itens.map((item) => item.funcionario.id)]),
        ]),
      );
  }
}

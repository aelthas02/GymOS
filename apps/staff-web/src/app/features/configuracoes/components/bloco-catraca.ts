import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import { Button, Field, FieldControl, Select, ToastService } from '@gymos/ui';
import { CatracaStore, type Teste } from '../data-access/catraca.store';
import {
  chaveDosMetodos,
  type Dispositivo,
  metodosDaChave,
  OPCOES_DE_RECONHECIMENTO,
  textoDaCatraca,
  textoDaSincronizacao,
} from '../utils/apresentacao';
import { mensagemDoCampo } from '../utils/formulario';
import { BaixarAgente } from './baixar-agente';
import { CartaoDoBloco } from './cartao-do-bloco';
import { ESTILOS_DOS_CAMPOS } from './estilos';

function textoDoTeste(teste: Teste): string {
  if (teste.fase === 'aguardando') {
    return 'Testando a conexão. O agente responde em até 30 segundos.';
  }
  if (teste.fase === 'erro') {
    return teste.mensagem;
  }
  const { estado, latenciaEmMs, motivo } = teste.resultado;
  switch (estado) {
    case 'ok':
      return latenciaEmMs === undefined
        ? 'Conexão confirmada.'
        : `Conexão confirmada em ${latenciaEmMs} ms.`;
    case 'falhou':
      return motivo ? `O teste falhou: ${motivo}` : 'O teste falhou.';
    default:
      return 'O agente da catraca não respondeu. Confira se o computador dele está ligado.';
  }
}

/** "Catraca": o equipamento, a situação dele e "Testar conexão". */
@Component({
  selector: 'app-bloco-catraca',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CatracaStore],
  imports: [ReactiveFormsModule, BaixarAgente, Button, CartaoDoBloco, Field, FieldControl, Select],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      .campos > ui-field {
        flex-basis: 180px;
      }
      ui-select {
        min-width: 0;
      }
      .acoes:not(:has(a, ui-button)) {
        display: none;
      }
      .catraca__situacao {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 14px;
      }
      .catraca__ponto {
        flex: none;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: var(--badge-late-fg);
      }
      .catraca__ponto--online {
        background: var(--badge-ok-fg);
      }
    `,
  ],
  host: { style: 'display: flex; flex-direction: column' },
  template: `
    <app-cartao-do-bloco
      titulo="Catraca"
      subtitulo="Facial ou biometria"
      [podeEditar]="podeEditar && escolhido() !== null"
      [estado]="store.catracas.estado()"
      [salvando]="store.catracas.salvando()"
      [erroAoSalvar]="store.catracas.erroAoSalvar()"
      (salvar)="salvar()"
      (tentarDeNovo)="store.catracas.carregar()"
    >
      @if (escolhido(); as catraca) {
        @if (opcoes().length > 1) {
          <ui-field label="Catraca ou leitor">
            <ui-select [options]="opcoes()" [value]="catraca.id" (valueChange)="escolher($event)" />
          </ui-field>
        }
        <div class="campos" [formGroup]="form">
          <ui-field label="Equipamento" [error]="erroDoNome()">
            <input
              uiFieldControl
              class="campo"
              formControlName="nome"
              maxlength="80"
              autocomplete="off"
              enterkeyhint="done"
            />
          </ui-field>
          <ui-field label="Reconhecimento">
            <ui-select
              [options]="reconhecimentos"
              [value]="reconhecimento()"
              [disabled]="!podeEditar"
              (valueChange)="escolherReconhecimento($event)"
            />
          </ui-field>
        </div>
        <div class="catraca__situacao">
          <span
            class="catraca__ponto"
            [class.catraca__ponto--online]="catraca.online"
            aria-hidden="true"
          ></span>
          {{ situacao() }}
        </div>
        @if (podeEditar) {
          <div class="acoes">
            <ui-button variant="outline" [loading]="testando()" (click)="store.testar(catraca.id)">
              Testar conexão
            </ui-button>
            <ui-button
              variant="outline"
              [loading]="store.sincronizando()"
              (click)="store.sincronizar()"
            >
              Sincronizar alunos
            </ui-button>
          </div>
        }
        @if (resultado()) {
          <p class="texto" role="status">{{ resultado() }}</p>
        }
        @if (store.erroDaSincronizacao(); as erro) {
          <p class="texto" role="alert">{{ erro }}</p>
        }
        @for (linha of sincronizacao(); track $index) {
          <p class="texto" role="status">{{ linha }}</p>
        }
      } @else {
        <p class="texto">Nenhuma catraca cadastrada ainda.</p>
      }
      @if (podeEditar) {
        <div class="acoes"><app-baixar-agente /></div>
      }
    </app-cartao-do-bloco>
  `,
})
export class BlocoCatraca {
  protected readonly store = inject(CatracaStore);
  private readonly toast = inject(ToastService);

  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode('configuracoes.catraca:editar');
  protected readonly reconhecimentos = OPCOES_DE_RECONHECIMENTO;

  protected readonly form = new FormGroup({
    nome: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(80)],
    }),
  });
  protected readonly reconhecimento = signal('');
  private readonly idEscolhido = signal<string | null>(null);
  private readonly enviado = signal(false);
  private readonly eventos = toSignal(this.form.events, { initialValue: null });
  private preenchidoCom: string | null = null;

  protected readonly escolhido = computed<Dispositivo | null>(() => {
    const dispositivos = this.store.catracas.dados()?.dispositivos ?? [];
    return (
      dispositivos.find((item) => item.id === this.idEscolhido()) ??
      dispositivos.find((item) => item.tipo === 'catraca') ??
      dispositivos[0] ??
      null
    );
  });
  protected readonly opcoes = computed(() =>
    (this.store.catracas.dados()?.dispositivos ?? []).map((item) => ({
      value: item.id,
      label: item.nome,
    })),
  );
  protected readonly situacao = computed(() => {
    const catraca = this.escolhido();
    if (!catraca) {
      return '';
    }
    const agente = this.store.catracas
      .dados()
      ?.agentes.find((item) => item.id === catraca.agenteId);
    return textoDaCatraca(catraca, agente, new Date());
  });
  protected readonly testando = computed(() => this.store.teste()?.fase === 'aguardando');
  protected readonly resultado = computed(() => {
    const teste = this.store.teste();
    return teste ? textoDoTeste(teste) : null;
  });
  /** Uma linha por agente; com mais de um, cada linha começa pelo nome dele. */
  protected readonly sincronizacao = computed(() => {
    const itens = this.store.sincronizacoes() ?? [];
    const agora = new Date();
    return itens.map((item) =>
      itens.length > 1
        ? `${item.agenteNome}: ${textoDaSincronizacao(item, agora)}`
        : textoDaSincronizacao(item, agora),
    );
  });
  protected readonly erroDoNome = computed(() => {
    this.eventos();
    return mensagemDoCampo(this.form.controls.nome, this.enviado());
  });

  constructor() {
    effect(() => {
      const catraca = this.escolhido();
      if (catraca) {
        untracked(() => this.preencher(catraca));
      }
    });
    this.store.catracas.carregar();
    this.store.carregarSincronizacoes();
  }

  protected escolher(id: string): void {
    this.idEscolhido.set(id);
    this.store.teste.set(null);
  }

  protected escolherReconhecimento(chave: string): void {
    this.reconhecimento.set(chave);
    this.form.markAsDirty();
  }

  protected salvar(): void {
    this.enviado.set(true);
    const catraca = this.escolhido();
    const nome = this.form.controls.nome.value.trim();
    if (!catraca || this.form.invalid || nome === '') {
      return;
    }
    this.store.salvar({ ...catraca, nome, metodos: metodosDaChave(this.reconhecimento()) }, () => {
      this.form.markAsPristine();
      this.toast.show({ message: 'Catraca salva.', tone: 'success' });
    });
  }

  private preencher(catraca: Dispositivo): void {
    // A situação é relida depois do teste: não desfaz o que ainda está sendo editado.
    if (this.preenchidoCom === catraca.id && this.form.dirty) {
      return;
    }
    this.preenchidoCom = catraca.id;
    this.enviado.set(false);
    this.reconhecimento.set(chaveDosMetodos(catraca.metodos));
    this.form.reset({ nome: catraca.nome });
    if (!this.podeEditar) {
      this.form.disable();
    }
  }
}

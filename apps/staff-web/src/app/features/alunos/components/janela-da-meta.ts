import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { KeyboardSafe, PERMISSION_CHECKER } from '@gymos/shared-forms';
import { Button, Modal, Select, type SelectOption } from '@gymos/ui';
import { firstValueFrom } from 'rxjs';
import type { MetaComProgresso, TipoDeMeta } from '../models/aluno';
import { dataDeIso, dataParaIso } from '../utils/datas';
import { ESTILOS_DAS_JANELAS_DO_ACOMPANHAMENTO } from './estilos-do-acompanhamento';

const TIPOS: readonly (SelectOption & { value: TipoDeMeta; unidade: string })[] = [
  { value: 'gordura', label: 'Gordura (%)', unidade: '%' },
  { value: 'peso', label: 'Peso (kg)', unidade: 'kg' },
  { value: 'massa_magra', label: 'Massa magra (kg)', unidade: 'kg' },
  { value: 'carga', label: 'Carga de um exercício (kg)', unidade: 'kg' },
  { value: 'frequencia', label: 'Frequência semanal (treinos)', unidade: 'treinos por semana' },
];

const CORPORAIS = new Set<TipoDeMeta>(['gordura', 'peso', 'massa_magra']);

const ORIGEM: Record<TipoDeMeta, string> = {
  gordura: 'da última avaliação física',
  peso: 'da última avaliação física',
  massa_magra: 'da última avaliação física',
  carga: 'da última carga registrada',
  frequencia: 'da média das últimas 4 semanas',
};

const numero = (texto: string): number => Number(texto.trim().replace(',', '.'));
const emTexto = (valor: number): string => String(valor).replace('.', ',');

/**
 * "Meta do aluno" no Acompanhamento: tipo, valor inicial (preenchido pela última avaliação, carga ou
 * frequência quando houver), alvo e prazo. Salva ou remove direto pela API.
 */
@Component({
  selector: 'app-janela-da-meta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Button, Modal, Select],
  styles: [ESTILOS_DAS_JANELAS_DO_ACOMPANHAMENTO],
  template: `
    <ui-modal
      [heading]="meta() ? 'Editar meta do aluno' : 'Definir meta do aluno'"
      [open]="aberta()"
      (openChange)="aoMudar($event)"
    >
      <form class="campos" novalidate appKeyboardSafe (submit)="salvar($event)">
        <div class="rotulado">
          <span class="rotulo">Tipo de meta</span>
          <ui-select
            ariaLabel="Tipo de meta"
            [options]="tipos"
            [value]="tipo()"
            (valueChange)="escolherTipo($event)"
          />
        </div>
        @if (tipo() === 'carga') {
          <div class="rotulado">
            <span class="rotulo">Exercício</span>
            <ui-select
              ariaLabel="Exercício"
              placeholder="Escolha o exercício"
              [options]="opcoesDeExercicio()"
              [value]="exercicio()"
              (valueChange)="escolherExercicio($event)"
            />
          </div>
        }
        <div class="dupla">
          <div class="rotulado">
            <label for="meta-inicial">Valor inicial ({{ unidade() }})</label>
            <input
              id="meta-inicial"
              class="campo"
              inputmode="decimal"
              autocomplete="off"
              enterkeyhint="next"
              maxlength="6"
              [value]="valorInicial()"
              (input)="valorInicial.set(texto($event))"
            />
          </div>
          <div class="rotulado">
            <label for="meta-alvo">Valor alvo ({{ unidade() }})</label>
            <input
              id="meta-alvo"
              class="campo"
              inputmode="decimal"
              autocomplete="off"
              enterkeyhint="next"
              maxlength="6"
              [value]="valorAlvo()"
              (input)="valorAlvo.set(texto($event))"
            />
          </div>
        </div>
        @if (origem(); as texto) {
          <p class="nota">{{ texto }}</p>
        }
        <div class="rotulado">
          <label for="meta-prazo">Prazo</label>
          <input
            id="meta-prazo"
            class="campo"
            inputmode="numeric"
            autocomplete="off"
            enterkeyhint="done"
            placeholder="dd/mm/aaaa"
            maxlength="10"
            [value]="prazo()"
            (input)="prazo.set(texto($event))"
          />
        </div>
        @if (erro(); as mensagem) {
          <p class="erro" role="alert">{{ mensagem }}</p>
        }
      </form>
      @if (meta()) {
        <ui-button footer variant="danger" [loading]="removendo()" (click)="remover()">
          Remover meta
        </ui-button>
      }
      <ui-button footer variant="outline" (click)="fechar.emit()">Cancelar</ui-button>
      <ui-button footer variant="accent" [loading]="salvando()" (click)="salvar()">
        Salvar meta
      </ui-button>
    </ui-modal>
  `,
})
export class JanelaDaMeta {
  private readonly api = inject(CLIENTE_DA_API);

  readonly aberta = input(false);
  readonly alunoId = input.required<string>();
  readonly meta = input<MetaComProgresso | null>(null);
  readonly exercicios = input<readonly string[]>([]);

  readonly fechar = output<void>();
  /** A meta salva, ou `null` quando foi removida. */
  readonly salva = output<MetaComProgresso | null>();

  /** Gordura, peso e massa magra são dado de saúde: só com `saude:avaliacoes:ver`. */
  private readonly veSaude = inject(PERMISSION_CHECKER).pode('saude:avaliacoes:ver');
  protected readonly tipos = TIPOS.filter((tipo) => this.veSaude || !CORPORAIS.has(tipo.value));
  protected readonly tipo = signal<TipoDeMeta>('gordura');
  protected readonly exercicio = signal('');
  protected readonly valorInicial = signal('');
  protected readonly valorAlvo = signal('');
  protected readonly prazo = signal('');
  private readonly inicio = signal<string | null>(null);
  protected readonly origem = signal<string | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly removendo = signal(false);

  protected readonly unidade = computed(
    () => TIPOS.find((tipo) => tipo.value === this.tipo())?.unidade ?? '',
  );
  protected readonly opcoesDeExercicio = computed<SelectOption[]>(() =>
    this.exercicios().map((nome) => ({ value: nome, label: nome })),
  );

  constructor() {
    // Cada abertura começa da meta atual (ou vazia, com o valor inicial sugerido).
    effect(() => {
      if (this.aberta()) {
        untracked(() => this.preencher());
      }
    });
  }

  protected texto(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected escolherTipo(valor: string): void {
    this.tipo.set(valor as TipoDeMeta);
    this.exercicio.set('');
    void this.sugerirInicial();
  }

  protected escolherExercicio(valor: string): void {
    this.exercicio.set(valor);
    void this.sugerirInicial();
  }

  protected async salvar(evento?: Event): Promise<void> {
    evento?.preventDefault();
    const valorInicial = numero(this.valorInicial());
    const valorAlvo = numero(this.valorAlvo());
    const prazo = dataParaIso(this.prazo());
    if (
      !this.valorInicial().trim() ||
      !this.valorAlvo().trim() ||
      Number.isNaN(valorInicial + valorAlvo)
    ) {
      this.erro.set('Informe o valor inicial e o valor alvo.');
      return;
    }
    if (!prazo) {
      this.erro.set('Informe o prazo no formato dd/mm/aaaa.');
      return;
    }
    if (this.tipo() === 'carga' && !this.exercicio()) {
      this.erro.set('Escolha o exercício da meta de carga.');
      return;
    }
    this.erro.set(null);
    this.salvando.set(true);
    try {
      const salva = await firstValueFrom(
        this.api.put(
          '/api/acompanhamento/alunos/{alunoId}/meta',
          {
            tipo: this.tipo(),
            exercicio: this.tipo() === 'carga' ? this.exercicio() : null,
            valorInicial,
            valorAlvo,
            inicio: this.inicio(),
            prazo,
          },
          { caminho: { alunoId: this.alunoId() } },
        ),
      );
      this.salva.emit(salva);
    } catch (falha) {
      this.erro.set(mensagemDoErro(falha));
    } finally {
      this.salvando.set(false);
    }
  }

  protected async remover(): Promise<void> {
    this.removendo.set(true);
    try {
      await firstValueFrom(
        this.api.delete('/api/acompanhamento/alunos/{alunoId}/meta', {
          caminho: { alunoId: this.alunoId() },
        }),
      );
      this.salva.emit(null);
    } catch (falha) {
      this.erro.set(mensagemDoErro(falha));
    } finally {
      this.removendo.set(false);
    }
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }

  private preencher(): void {
    this.erro.set(null);
    this.origem.set(null);
    const atual = this.meta()?.meta;
    if (atual) {
      this.tipo.set(atual.tipo);
      this.exercicio.set(atual.exercicio ?? '');
      this.valorInicial.set(emTexto(atual.valorInicial));
      this.valorAlvo.set(emTexto(atual.valorAlvo));
      this.prazo.set(dataDeIso(atual.prazo));
      this.inicio.set(atual.inicio);
      return;
    }
    this.tipo.set(this.veSaude ? 'gordura' : 'carga');
    this.exercicio.set('');
    this.valorInicial.set('');
    this.valorAlvo.set('');
    this.prazo.set('');
    this.inicio.set(null);
    void this.sugerirInicial();
  }

  /** O valor inicial da última avaliação, carga ou frequência; sem dado, o campo fica livre. */
  private async sugerirInicial(): Promise<void> {
    const tipo = this.tipo();
    this.origem.set(null);
    this.inicio.set(null);
    if (tipo === 'carga' && !this.exercicio()) {
      return;
    }
    try {
      const { medida } = await firstValueFrom(
        this.api.get('/api/acompanhamento/alunos/{alunoId}/meta/valor-inicial', {
          caminho: { alunoId: this.alunoId() },
          consulta: { tipo, ...(tipo === 'carga' ? { exercicio: this.exercicio() } : {}) },
        }),
      );
      if (tipo !== this.tipo()) {
        return;
      }
      if (medida) {
        this.valorInicial.set(emTexto(medida.valor));
        this.inicio.set(medida.dia);
        this.origem.set(`Valor inicial ${ORIGEM[tipo]} (${dataDeIso(medida.dia)}).`);
      } else {
        this.valorInicial.set('');
        this.origem.set('Sem dado registrado: informe o valor inicial.');
      }
    } catch {
      this.origem.set(null);
    }
  }
}

function mensagemDoErro(falha: unknown): string {
  if (falha instanceof HttpErrorResponse) {
    const mensagem = (falha.error as { message?: unknown } | null)?.message;
    if (typeof mensagem === 'string') {
      return mensagem;
    }
    if (falha.status === 403) {
      return 'Você não tem permissão para definir a meta.';
    }
  }
  return 'Não foi possível salvar agora. Tente de novo.';
}

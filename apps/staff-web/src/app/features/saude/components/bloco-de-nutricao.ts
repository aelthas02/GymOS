import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { KeyboardSafe } from '@gymos/shared-forms';
import { Button, Checkbox, Modal, Select, type SelectOption, Toggle } from '@gymos/ui';
import type { ConfiguracaoDaAgenda, ConfiguracaoDeNutricao } from '../models/nutricao';
import {
  ESTILOS_DA_CHAVE,
  ESTILOS_DAS_JANELAS,
  ESTILOS_DAS_LINHAS,
  ESTILOS_DOS_CARTOES,
  ESTILOS_DOS_CONTROLES,
} from '../utils/estilos';
import { horaCurta, OPCOES_DE_DIAS, resumoDoAtendimento } from '../utils/nutricao';

export type CampoNumericoDaNutricao = 'duracaoMinutos' | 'cancelamentoSemPenalidadeHoras';

type Janela = 'atendimento' | 'almoco' | null;
type CampoDeHorario = 'inicio' | 'fim' | 'almocoInicio' | 'almocoFim';

const PRIMEIRA_ATIVA = 'primeira';

/** O bloco "Nutrição" de `SaudeConfig.html`: a agenda da nutricionista. */
@Component({
  selector: 'app-bloco-de-nutricao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Button, Checkbox, Modal, Select, Toggle],
  styles: [
    ESTILOS_DOS_CARTOES,
    ESTILOS_DAS_JANELAS,
    ESTILOS_DOS_CONTROLES,
    ESTILOS_DA_CHAVE,
    ESTILOS_DAS_LINHAS,
    `
      :host {
        display: block;
      }
      /* As larguras e a altura das caixas de SaudeConfig.html. */
      .escolher--forte {
        width: 192px;
        height: 40px;
      }
      .escolher--forte.escolher--curto {
        width: 112px;
      }
      .dias {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 16px;
      }
      .par {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }
    `,
  ],
  template: `
    @if (configuracao(); as atual) {
      <section class="cartao" data-tutorial="nutricao" aria-labelledby="titulo-da-nutricao">
        <h2 class="titulo" id="titulo-da-nutricao">Nutrição</h2>
        <p class="subtitulo">Agenda da nutricionista</p>
        <div class="linha">
          <div class="linha__texto">
            <div class="linha__titulo">Atendimento</div>
            <div class="linha__descricao">Dias e horários</div>
          </div>
          <button
            type="button"
            class="escolher escolher--forte"
            [disabled]="desligado()"
            (click)="janela.set('atendimento')"
          >
            {{ atendimento() }}
          </button>
        </div>
        <div class="linha">
          <div class="linha__texto">
            <div class="linha__titulo">Duração da consulta</div>
            <div class="linha__descricao">Padrão</div>
          </div>
          <span class="numero">
            <input
              class="campo"
              inputmode="numeric"
              autocomplete="off"
              enterkeyhint="next"
              maxlength="3"
              aria-label="Duração da consulta (min)"
              [disabled]="desligado()"
              [value]="textos().duracaoMinutos"
              (input)="digitar('duracaoMinutos', $event)"
            />
            <span>min</span>
          </span>
        </div>
        <div class="linha">
          <div class="linha__texto">
            <div class="linha__titulo">Intervalo de almoço</div>
            <div class="linha__descricao">Sem consultas</div>
          </div>
          <button
            type="button"
            class="escolher escolher--forte escolher--curto"
            aria-haspopup="dialog"
            [disabled]="desligado()"
            (click)="janela.set('almoco')"
          >
            {{ almoco() }}
          </button>
        </div>
        <div class="linha">
          <div class="linha__texto">
            <div class="linha__titulo">Cancelar sem penalidade até</div>
            <div class="linha__descricao">Antes da consulta</div>
          </div>
          <span class="numero">
            <input
              class="campo"
              inputmode="numeric"
              autocomplete="off"
              enterkeyhint="done"
              maxlength="3"
              aria-label="Cancelar sem penalidade até (horas)"
              [disabled]="desligado()"
              [value]="textos().cancelamentoSemPenalidadeHoras"
              (input)="digitar('cancelamentoSemPenalidadeHoras', $event)"
            />
            <span>horas</span>
          </span>
        </div>
        <div class="linha">
          <div class="linha__texto">
            <div class="linha__titulo">Marcar falta automaticamente</div>
            <div class="linha__descricao">Se o aluno não comparecer</div>
          </div>
          <ui-toggle
            label="Marcar falta automaticamente"
            [hideLabel]="true"
            [disabled]="desligado()"
            [checked]="atual.faltaAutomatica"
            (checkedChange)="mudar.emit({ faltaAutomatica: $event })"
          />
        </div>
      </section>

      <ui-modal
        heading="Atendimento"
        [open]="janela() === 'atendimento'"
        (openChange)="aoMudar($event)"
      >
        <div class="campos" appKeyboardSafe>
          <div class="rotulado">
            <span class="rotulo">Nutricionista</span>
            <ui-select
              ariaLabel="Nutricionista"
              [options]="nutricionistas()"
              [value]="atual.profissionalId ?? primeiraAtiva"
              (valueChange)="escolherNutricionista($event)"
            />
          </div>
          <div class="rotulado">
            <span class="rotulo">Dias</span>
            <div class="dias">
              @for (opcao of dias(); track opcao.dia) {
                <ui-checkbox [checked]="opcao.marcado" (checkedChange)="marcar(opcao.dia, $event)">
                  {{ opcao.nome }}
                </ui-checkbox>
              }
            </div>
          </div>
          <div class="par">
            <div class="rotulado">
              <label for="nutricao-inicio">Primeiro horário</label>
              <input
                id="nutricao-inicio"
                class="campo"
                type="time"
                enterkeyhint="next"
                [value]="atual.inicio"
                (input)="horario('inicio', $event)"
              />
            </div>
            <div class="rotulado">
              <label for="nutricao-fim">Último horário</label>
              <input
                id="nutricao-fim"
                class="campo"
                type="time"
                enterkeyhint="done"
                [value]="atual.fim"
                (input)="horario('fim', $event)"
              />
            </div>
          </div>
          <p class="nota">Salve as alterações para valer.</p>
        </div>
        <ui-button footer variant="accent" (click)="janela.set(null)">Pronto</ui-button>
      </ui-modal>

      <ui-modal
        heading="Intervalo de almoço"
        [open]="janela() === 'almoco'"
        (openChange)="aoMudar($event)"
      >
        <div class="campos" appKeyboardSafe>
          <div class="par">
            <div class="rotulado">
              <label for="nutricao-almoco-inicio">Começa</label>
              <input
                id="nutricao-almoco-inicio"
                class="campo"
                type="time"
                enterkeyhint="next"
                [value]="atual.almocoInicio ?? ''"
                (input)="horario('almocoInicio', $event)"
              />
            </div>
            <div class="rotulado">
              <label for="nutricao-almoco-fim">Termina</label>
              <input
                id="nutricao-almoco-fim"
                class="campo"
                type="time"
                enterkeyhint="done"
                [value]="atual.almocoFim ?? ''"
                (input)="horario('almocoFim', $event)"
              />
            </div>
          </div>
          <p class="nota">Deixe os dois vazios para não ter intervalo.</p>
        </div>
        <ui-button footer variant="accent" (click)="janela.set(null)">Pronto</ui-button>
      </ui-modal>
    }
  `,
})
export class BlocoDeNutricao {
  readonly configuracao = input<ConfiguracaoDaAgenda | null>(null);
  readonly textos = input.required<Record<CampoNumericoDaNutricao, string>>();
  readonly desligado = input(false);

  readonly mudar = output<Partial<ConfiguracaoDeNutricao>>();
  readonly digitou = output<{ campo: CampoNumericoDaNutricao; valor: string }>();

  protected readonly primeiraAtiva = PRIMEIRA_ATIVA;
  protected readonly janela = signal<Janela>(null);

  protected readonly atendimento = computed(() => {
    const atual = this.configuracao();
    return atual ? resumoDoAtendimento(atual.diasDeAtendimento, atual.inicio, atual.fim) : '';
  });
  protected readonly almoco = computed(() => {
    const atual = this.configuracao();
    return atual?.almocoInicio && atual.almocoFim
      ? `${horaCurta(atual.almocoInicio)} às ${horaCurta(atual.almocoFim)}`
      : 'Sem intervalo';
  });
  protected readonly dias = computed(() => {
    const marcados = new Set(this.configuracao()?.diasDeAtendimento ?? []);
    return OPCOES_DE_DIAS.map((opcao) => ({ ...opcao, marcado: marcados.has(opcao.dia) }));
  });
  protected readonly nutricionistas = computed<SelectOption[]>(() => [
    { value: PRIMEIRA_ATIVA, label: 'A primeira ativa da equipe' },
    ...(this.configuracao()?.profissionais ?? []).map(({ id, nome }) => ({
      value: id,
      label: nome,
    })),
  ]);

  protected escolherNutricionista(valor: string): void {
    this.mudar.emit({ profissionalId: valor === PRIMEIRA_ATIVA ? null : valor });
  }

  protected marcar(dia: number, marcado: boolean): void {
    const dias = new Set(this.configuracao()?.diasDeAtendimento ?? []);
    if (marcado) {
      dias.add(dia);
    } else {
      dias.delete(dia);
    }
    this.mudar.emit({ diasDeAtendimento: [...dias].sort((a, b) => a - b) });
  }

  protected horario(campo: CampoDeHorario, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (campo === 'almocoInicio' || campo === 'almocoFim') {
      this.mudar.emit({ [campo]: valor || null });
    } else if (valor) {
      this.mudar.emit({ [campo]: valor });
    }
  }

  protected digitar(campo: CampoNumericoDaNutricao, evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const valor = entrada.value.replace(/\D/g, '');
    entrada.value = valor;
    this.digitou.emit({ campo, valor });
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.janela.set(null);
    }
  }
}

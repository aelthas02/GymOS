import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import { Button, Toggle } from '@gymos/ui';
import type { RegrasDeAcesso as Regras } from '../models/acesso';
import { horaCheia } from '../utils/apresentacao';
import { ESTILOS_DO_CARTAO } from './estilos';
import { ESTILOS_DAS_REGRAS } from './estilos-das-regras';

type Campo = 'bloqueio' | 'horario' | 'limite' | 'passback';

interface Rascunho {
  bloqueio: string;
  abertura: string;
  fechamento: string;
  limite: string;
  antiPassback: boolean;
}

const paraTexto = (valor: number | null): string => (valor === null ? '' : String(valor));

/** Vazio é "sem a regra" (`null`); fora da faixa ou não inteiro é `undefined`. */
function inteiroOpcional(texto: string, maximo: number): number | null | undefined {
  if (texto.trim() === '') {
    return null;
  }
  const valor = Number(texto);
  return Number.isInteger(valor) && valor >= 1 && valor <= maximo ? valor : undefined;
}

/**
 * "Regras de acesso": cada valor vira campo ao ser tocado, e "Salvar regras" grava tudo. Sem
 * `configuracoes.catraca:editar` (o que a API exige) os valores são só texto e o botão não aparece.
 */
@Component({
  selector: 'app-regras-de-acesso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Toggle, Permission],
  styles: [ESTILOS_DO_CARTAO, ESTILOS_DAS_REGRAS],
  template: `
    <section class="cartao">
      <h2>Regras de acesso</h2>

      <div class="regra">
        <span>Bloquear aluno em atraso</span>
        @if (editando().has('bloqueio')) {
          <span class="edicao">
            Após
            <input
              type="number"
              inputmode="numeric"
              min="1"
              max="90"
              aria-label="Dias de atraso para bloquear (vazio não bloqueia)"
              [attr.aria-describedby]="erros().bloqueio ? 'erro-bloqueio' : null"
              [attr.aria-invalid]="erros().bloqueio ? 'true' : null"
              [value]="rascunho().bloqueio"
              (input)="mudar('bloqueio', $event)"
            />
            dias
          </span>
        } @else if (podeEditar) {
          <button type="button" class="valor" title="Alterar" (click)="editar('bloqueio')">
            {{ textos().bloqueio }}
          </button>
        } @else {
          <b>{{ textos().bloqueio }}</b>
        }
        @if (erros().bloqueio) {
          <p class="erro" id="erro-bloqueio" role="alert">{{ erros().bloqueio }}</p>
        }
      </div>

      <div class="regra">
        <span>Horário de funcionamento</span>
        @if (editando().has('horario')) {
          <span class="edicao">
            <input
              type="time"
              aria-label="Início do funcionamento"
              [value]="rascunho().abertura"
              (input)="mudar('abertura', $event)"
            />
            às
            <input
              type="time"
              aria-label="Fim do funcionamento"
              [attr.aria-describedby]="erros().horario ? 'erro-horario' : null"
              [attr.aria-invalid]="erros().horario ? 'true' : null"
              [value]="rascunho().fechamento"
              (input)="mudar('fechamento', $event)"
            />
          </span>
        } @else if (podeEditar) {
          <button type="button" class="valor" title="Alterar" (click)="editar('horario')">
            {{ textos().horario }}
          </button>
        } @else {
          <b>{{ textos().horario }}</b>
        }
        @if (editando().has('horario') && viraODia()) {
          <p class="dica">O horário vira o dia: o fim é no dia seguinte.</p>
        }
        @if (erros().horario) {
          <p class="erro" id="erro-horario" role="alert">{{ erros().horario }}</p>
        }
      </div>

      <div class="regra">
        <span>Aulas e lutas</span>
        <b>Só com plano que inclui</b>
      </div>

      <div class="regra">
        <span>Limite por dia</span>
        @if (editando().has('limite')) {
          <span class="edicao">
            <input
              type="number"
              inputmode="numeric"
              min="1"
              max="24"
              aria-label="Entradas por dia (vazio não limita)"
              [attr.aria-describedby]="erros().limite ? 'erro-limite' : null"
              [attr.aria-invalid]="erros().limite ? 'true' : null"
              [value]="rascunho().limite"
              (input)="mudar('limite', $event)"
            />
            por dia
          </span>
        } @else if (podeEditar) {
          <button type="button" class="valor" title="Alterar" (click)="editar('limite')">
            {{ textos().limite }}
          </button>
        } @else {
          <b>{{ textos().limite }}</b>
        }
        @if (erros().limite) {
          <p class="erro" id="erro-limite" role="alert">{{ erros().limite }}</p>
        }
      </div>

      <div class="regra">
        <span>Anti-passback</span>
        @if (editando().has('passback')) {
          <ui-toggle
            label="Anti-passback"
            [hideLabel]="true"
            [checked]="rascunho().antiPassback"
            (checkedChange)="mudarPassback($event)"
          />
        } @else if (podeEditar) {
          <button type="button" class="valor" title="Alterar" (click)="editar('passback')">
            {{ textos().passback }}
          </button>
        } @else {
          <b>{{ textos().passback }}</b>
        }
      </div>

      @if (falha()) {
        <p class="erro" role="alert">{{ falha() }}</p>
      }
      <div class="salvar" *appPermission="'configuracoes.catraca:editar'">
        <ui-button variant="accent" size="lg" [loading]="salvando()" (click)="enviar()">
          Salvar regras
        </ui-button>
      </div>
    </section>
  `,
})
export class RegrasDeAcesso {
  readonly regras = input.required<Regras>();
  readonly salvando = input(false);
  /** Motivo da recusa devolvido pela API. */
  readonly falha = input('');
  readonly salvar = output<Regras>();

  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode('configuracoes.catraca:editar');

  protected readonly rascunho = linkedSignal<Rascunho>(() => {
    const regras = this.regras();
    return {
      bloqueio: paraTexto(regras.bloqueioPorAtrasoDias),
      abertura: regras.abertura,
      fechamento: regras.fechamento,
      limite: paraTexto(regras.limitePorDia),
      antiPassback: regras.antiPassback,
    };
  });
  /** Os campos abertos fecham quando chegam regras novas (depois de salvar). */
  protected readonly editando = linkedSignal<Regras, ReadonlySet<Campo>>({
    source: () => this.regras(),
    computation: () => new Set<Campo>(),
  });
  protected readonly erros = signal<Partial<Record<Campo, string>>>({});

  protected readonly textos = computed(() => {
    const { bloqueioPorAtrasoDias: bloqueio, limitePorDia: limite, ...regras } = this.regras();
    return {
      bloqueio:
        bloqueio === null ? 'Não bloqueia' : `Após ${bloqueio} ${bloqueio === 1 ? 'dia' : 'dias'}`,
      horario: `${horaCheia(regras.abertura)} às ${horaCheia(regras.fechamento)}`,
      limite: limite === null ? 'Sem limite' : `${limite} ${limite === 1 ? 'entrada' : 'entradas'}`,
      passback: regras.antiPassback ? 'Ativo' : 'Desligado',
    };
  });

  /** Fim antes do início é horário que passa da meia-noite, como a regra da API. */
  protected readonly viraODia = computed(() => {
    const { abertura, fechamento } = this.rascunho();
    return abertura !== '' && fechamento !== '' && fechamento < abertura;
  });

  protected editar(campo: Campo): void {
    this.editando.update((atuais) => new Set([...atuais, campo]));
  }

  protected mudar(chave: Exclude<keyof Rascunho, 'antiPassback'>, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.rascunho.update((atual) => ({ ...atual, [chave]: valor }));
  }

  protected mudarPassback(antiPassback: boolean): void {
    this.rascunho.update((atual) => ({ ...atual, antiPassback }));
  }

  protected enviar(): void {
    const { bloqueio, abertura, fechamento, limite, antiPassback } = this.rascunho();
    const bloqueioPorAtrasoDias = inteiroOpcional(bloqueio, 90);
    const limitePorDia = inteiroOpcional(limite, 24);
    const erros: Partial<Record<Campo, string>> = {};
    if (bloqueioPorAtrasoDias === undefined) {
      erros.bloqueio = 'Use de 1 a 90 dias, ou deixe vazio para não bloquear.';
    }
    if (!abertura || !fechamento) {
      erros.horario = 'Informe o início e o fim.';
    } else if (fechamento === abertura) {
      erros.horario = 'O início e o fim não podem ser iguais.';
    }
    if (limitePorDia === undefined) {
      erros.limite = 'Use de 1 a 24 entradas, ou deixe vazio para não limitar.';
    }
    this.erros.set(erros);
    const comErro = Object.keys(erros) as Campo[];
    if (comErro.length > 0) {
      this.editando.update((atuais) => new Set([...atuais, ...comErro]));
      return;
    }
    this.salvar.emit({
      bloqueioPorAtrasoDias: bloqueioPorAtrasoDias ?? null,
      abertura,
      fechamento,
      limitePorDia: limitePorDia ?? null,
      antiPassback,
    });
  }
}

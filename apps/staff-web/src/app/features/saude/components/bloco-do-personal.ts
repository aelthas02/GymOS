import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { ConfiguracaoDePersonal } from '../models/personal';
import { ESTILOS_DOS_CARTOES, ESTILOS_DAS_LINHAS, ESTILOS_DOS_CONTROLES } from '../utils/estilos';

export type CampoDoPersonal = keyof ConfiguracaoDePersonal;

const LINHAS: readonly {
  campo: CampoDoPersonal;
  titulo: string;
  descricao: string;
  unidade: string;
}[] = [
  { campo: 'duracaoMinutos', titulo: 'Duração da sessão', descricao: 'Padrão', unidade: 'min' },
  {
    campo: 'validadeDias',
    titulo: 'Validade dos pacotes',
    descricao: 'Depois disso as sessões vencem',
    unidade: 'dias',
  },
  {
    campo: 'cancelamentoSemPerderHoras',
    titulo: 'Cancelar sem perder a sessão',
    descricao: 'Antes do horário',
    unidade: 'horas',
  },
  {
    campo: 'lembreteHorasAntes',
    titulo: 'Lembrete ao aluno',
    descricao: 'Antes da sessão',
    unidade: 'horas',
  },
];

/** O bloco "Personal trainer" de `SaudeConfig.html`: quatro números. */
@Component({
  selector: 'app-bloco-do-personal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    ESTILOS_DOS_CARTOES,
    ESTILOS_DOS_CONTROLES,
    ESTILOS_DAS_LINHAS,
    `
      :host {
        display: block;
      }
    `,
  ],
  template: `
    <section class="cartao" data-tutorial="personal" aria-labelledby="titulo-do-personal">
      <h2 class="titulo" id="titulo-do-personal">Personal trainer</h2>
      <p class="subtitulo">Sessões e pacotes</p>
      @for (linha of linhas; track linha.campo) {
        <div class="linha">
          <div class="linha__texto">
            <div class="linha__titulo">{{ linha.titulo }}</div>
            <div class="linha__descricao">{{ linha.descricao }}</div>
          </div>
          <span class="numero">
            <input
              class="campo"
              inputmode="numeric"
              autocomplete="off"
              enterkeyhint="next"
              maxlength="3"
              [attr.aria-label]="linha.titulo + ' (' + linha.unidade + ')'"
              [disabled]="desligado()"
              [value]="textos()[linha.campo]"
              (input)="digitar(linha.campo, $event)"
            />
            <span>{{ linha.unidade }}</span>
          </span>
        </div>
      }
    </section>
  `,
})
export class BlocoDoPersonal {
  readonly textos = input.required<Record<CampoDoPersonal, string>>();
  readonly desligado = input(false);

  readonly digitou = output<{ campo: CampoDoPersonal; valor: string }>();

  protected readonly linhas = LINHAS;

  protected digitar(campo: CampoDoPersonal, evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const valor = entrada.value.replace(/\D/g, '');
    entrada.value = valor;
    this.digitou.emit({ campo, valor });
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { KeyboardSafe } from '@gymos/shared-forms';
import { type ConfiguracaoDeTutorial, EmptyState, Icon, Modal, VideoEmbed } from '@gymos/ui';
import { Tela } from '../../../core/componentes/tela';
import { mensagemDoErro } from '../../../core/mensagem-da-api';
import { Pausa } from '../data-access/pausa';
import {
  type Alternativa,
  type LinhaDoTreino,
  textoDaCarga,
  TreinoStore,
} from '../data-access/treino.store';

const NOTAS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const CONFETES = Array.from({ length: 14 }, (_, indice) => indice);
const CARGA_VALIDA = /^\d{1,4}([.,]\d{1,2})?$/;

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'abas', numero: 1, texto: 'Escolha o treino da ficha' },
    { alvo: 'andamento', numero: 2, texto: 'Quanto já foi feito hoje' },
    { alvo: 'lista', numero: 3, texto: 'Toque no número ao concluir' },
    { alvo: 'finalizar', numero: 4, texto: 'Finalize quando terminar' },
  ],
};

@Component({
  selector: 'app-treino-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Icon, KeyboardSafe, Modal, RouterLink, VideoEmbed, Tela],
  providers: [TreinoStore],
  styles: `
    .abas {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(104px, 1fr);
      gap: 4px;
      overflow-x: auto;
      scrollbar-width: none;
      padding: 4px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    .abas button {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 48px;
      padding: 4px;
      border: 0;
      border-radius: var(--radius-control);
      background: none;
      color: var(--ink);
      font: var(--font-weight-semibold) 13px/16px var(--font);
      cursor: pointer;
    }
    .abas small {
      font-size: 12px;
      font-weight: var(--font-weight-medium);
      color: var(--muted);
    }
    .abas button[aria-pressed='true'] {
      background: var(--accent-strong);
      color: var(--on-accent-strong);
    }
    .abas button[aria-pressed='true'] small {
      color: var(--on-accent-strong-muted);
    }
    .foco {
      margin-top: 4px;
      font-size: 20px;
      line-height: 24px;
      font-weight: var(--font-weight-bold);
    }
    .progresso {
      margin-top: 12px;
      font-size: 14px;
      color: var(--on-accent-strong-muted);
    }
    .trilho {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
      gap: 4px;
      margin-top: 8px;
    }
    .trilho span {
      height: 8px;
      border-radius: 4px;
      background: var(--accent-strong-track);
    }
    .trilho .passo--feito {
      background: var(--accent-on-strong);
    }
    @media (prefers-reduced-motion: no-preference) {
      .trilho .passo--feito {
        animation: encher 300ms ease-out;
        transform-origin: left;
      }
      .marca--feito {
        animation: marcar 250ms ease-out;
      }
    }
    @keyframes encher {
      from {
        transform: scaleX(0);
      }
    }
    @keyframes marcar {
      from {
        transform: scale(0.7);
      }
    }
    .cabecalho {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .finalizar {
      flex: none;
      min-height: 44px;
      padding: 0 16px;
      border: 1px solid var(--on-accent-strong-muted);
      border-radius: var(--radius-control);
      background: none;
      color: inherit;
      font: var(--font-weight-bold) 13px var(--font);
      cursor: pointer;
    }
    .exercicios {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    .proximo {
      border-color: var(--accent-strong);
      box-shadow: inset 0 0 0 1px var(--accent-strong);
    }
    .cima {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px;
    }
    .carga {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-width: 88px;
      max-width: 45%;
      min-height: 44px;
      padding: 0 12px;
      border: 1px solid var(--accent-soft-border);
      border-radius: var(--radius-control);
      background: var(--accent-soft);
      color: var(--ink);
      font: var(--font-weight-bold) 14px var(--font);
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }
    /* Ações do exercício: uma linha só, com colunas iguais. */
    .extras {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(0, 1fr);
      border-top: 1px solid var(--divider);
    }
    .extra {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-width: 0;
      min-height: 44px;
      padding: 0 4px;
      border: 0;
      background: none;
      color: var(--ink);
      font: var(--font-weight-semibold) 13px var(--font);
      font-variant-numeric: tabular-nums;
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
    }
    .extra ~ .extra {
      border-left: 1px solid var(--divider);
    }
    .extra--contando {
      background: var(--accent-strong);
      color: var(--on-accent-strong);
    }
    .extra:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: -4px;
    }
    @media (max-width: 359px) {
      .extra ui-icon {
        display: none;
      }
    }
    /* Com quatro ações a linha aperta: só os textos, e a pausa mostra só o tempo. */
    @media (max-width: 419px) {
      .extras--quatro .extra ui-icon,
      .extras--quatro .extra__acao {
        display: none;
      }
    }
    .no-lugar {
      overflow: hidden;
      color: var(--accent-text);
      font-size: 13px;
      line-height: 18px;
      font-weight: var(--font-weight-semibold);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .opcoes {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 12px 0 0;
      padding: 0;
      list-style: none;
    }
    .opcao {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 64px;
      padding: 8px 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
      color: var(--ink);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .opcao[aria-pressed='true'] {
      border-color: var(--accent-strong);
      box-shadow: inset 0 0 0 1px var(--accent-strong);
    }
    .opcao:disabled {
      opacity: 0.6;
      cursor: default;
    }
    .opcao__texto {
      flex: 1;
      min-width: 0;
    }
    .opcao__nome {
      font-size: 16px;
      line-height: 22px;
      font-weight: var(--font-weight-bold);
    }
    .opcao__meta {
      color: var(--muted);
      font-size: 13px;
      line-height: 18px;
    }
    .opcao__carga {
      flex: none;
      font-size: 14px;
      font-weight: var(--font-weight-bold);
      font-variant-numeric: tabular-nums;
    }
    .tipos {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .tipos .chip {
      padding: 0 8px;
    }
    .voltar {
      margin-top: 12px;
      width: 100%;
    }
    /* Vazio, sai do fluxo (sem espaço sobrando) e continua sendo anunciado ao preencher. */
    .aviso-pausa:empty {
      position: absolute;
    }
    .festa {
      position: relative;
      overflow: hidden;
      padding: 8px 0 4px;
      text-align: center;
    }
    .trofeu {
      font-size: 48px;
    }
    .confete {
      position: absolute;
      top: -12px;
      width: 8px;
      height: 12px;
      border-radius: 2px;
      background: var(--accent);
      animation: cair 1.4s ease-in both;
    }
    .confete:nth-of-type(3n) {
      background: var(--accent-graphic);
    }
    .confete:nth-of-type(3n + 1) {
      background: var(--accent-strong);
    }
    @keyframes cair {
      to {
        transform: translateY(190px) rotate(320deg);
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .confete {
        display: none;
      }
    }
    .marca {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      padding: 0;
      border: 2px solid var(--border-dashed);
      border-radius: 50%;
      background: var(--surface);
      color: var(--muted);
      font: var(--font-weight-bold) 14px var(--font);
      cursor: pointer;
    }
    .marca--feito {
      border: 0;
      background: var(--accent);
      color: var(--accent-contrast);
      font-size: 18px;
    }
    .dados {
      flex: 1;
      min-width: 0;
    }
    .nome {
      font-size: 16px;
      line-height: 24px;
      font-weight: var(--font-weight-bold);
    }
    .peso {
      min-height: 64px;
      font-size: 32px;
      font-weight: var(--font-weight-bold);
    }
    .notas {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 8px;
    }
    .notas .botao {
      padding: 0;
    }
  `,
  template: `
    <app-tela
      [tutorial]="tutorial"
      titulo="Treino"
      [estado]="store.recurso.estado()"
      (tentar)="store.recurso.carregar()"
    >
      @if (store.selecionado(); as treino) {
        <div class="abas" role="group" aria-label="Treinos da ficha" data-tutorial="abas">
          @for (opcao of store.treinos(); track opcao.nome) {
            <button
              type="button"
              [attr.aria-pressed]="opcao.nome === treino.nome"
              [attr.aria-label]="opcao.nome + ': ' + opcao.foco"
              (click)="store.escolher(opcao.nome)"
            >
              <small>{{ opcao.nome }}</small>
              {{ opcao.foco }}
            </button>
          }
        </div>

        <section
          class="cartao cartao--escuro"
          aria-label="Andamento do treino"
          data-tutorial="andamento"
        >
          <div class="cabecalho">
            <div>
              <div class="rotulo">
                {{ store.ehODeHoje() ? 'Treino de hoje' : 'Treino ' + treino.nome }}
              </div>
              <div class="foco">{{ treino.foco }}</div>
            </div>
            <!-- Com tudo marcado e sem nota, é por aqui que se volta à avaliação do esforço. -->
            @if (store.proximo() || !store.concluido()) {
              <button
                type="button"
                class="finalizar"
                data-tutorial="finalizar"
                (click)="pedirParaFinalizar()"
              >
                Finalizar treino
              </button>
            }
          </div>
          <div class="progresso" role="status">
            {{ store.progresso().feitos }} de {{ store.progresso().total }} exercícios feitos
          </div>
          <div class="trilho" aria-hidden="true">
            @for (linha of store.linhas(); track linha.original) {
              <span [class.passo--feito]="$index < store.progresso().feitos"></span>
            }
          </div>
        </section>

        <section data-tutorial="lista">
          <ul class="exercicios">
            @for (linha of store.linhas(); track linha.original) {
              <li [class.proximo]="linha.original === store.proximo()?.original">
                <div class="cima">
                  <button
                    type="button"
                    class="marca"
                    [class.marca--feito]="linha.feito"
                    [attr.aria-pressed]="linha.feito"
                    [attr.aria-label]="'Marcar ' + linha.nome + ' como feito'"
                    (click)="marcar(linha)"
                  >
                    {{ linha.feito ? '✓' : linha.numero }}
                  </button>
                  <div class="dados">
                    <div class="nome">{{ linha.nome }}</div>
                    @if (linha.noLugarDe) {
                      <div class="no-lugar">no lugar de {{ linha.noLugarDe }}</div>
                    }
                    <div class="apagado">{{ linha.series }}</div>
                  </div>
                  <button
                    type="button"
                    class="carga"
                    [attr.aria-label]="'Alterar carga de ' + linha.nome + ': ' + linha.carga"
                    (click)="editarCarga(linha)"
                  >
                    {{ linha.carga }} <ui-icon name="edit" [size]="16" />
                  </button>
                </div>
                <div class="extras" [class.extras--quatro]="!!linha.videoUrl">
                  @if (emPausa(linha.nome); as tempo) {
                    <button
                      type="button"
                      class="extra extra--contando"
                      [attr.aria-label]="'Cancelar a pausa de ' + linha.nome"
                      (click)="pausa.cancelar()"
                    >
                      <span role="timer">{{ tempo }}</span><span class="extra__acao"
                        >&nbsp;· Cancelar</span
                      >
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="extra"
                      [attr.aria-label]="'Pausa de 1 minuto em ' + linha.nome"
                      (click)="pausa.iniciar(linha.nome)"
                    >
                      <ui-icon name="relogio" [size]="16" />Pausa 1 min
                    </button>
                  }
                  <a
                    class="extra"
                    [routerLink]="['/treino/evolucao', linha.nome]"
                    [attr.aria-label]="'Evolução de ' + linha.nome"
                  >
                    <ui-icon name="grafico" [size]="16" />Evolução
                  </a>
                  @if (linha.videoUrl) {
                    <button type="button" class="extra" (click)="vendo.set(linha)">
                      <ui-icon name="video" [size]="16" />Vídeo
                    </button>
                  }
                  <button
                    type="button"
                    class="extra"
                    aria-haspopup="dialog"
                    [attr.aria-label]="'Alternativas para ' + linha.original"
                    (click)="trocando.set(linha.original)"
                  >
                    <ui-icon name="dumbbell" [size]="16" />Alternativas
                  </button>
                </div>
              </li>
            }
          </ul>
        </section>

        @if (store.pendentes() > 0) {
          <p class="recado apagado" role="status">
            Guardado no aparelho. Enviamos quando a conexão voltar.
          </p>
        }

        <p class="recado apagado aviso-pausa" role="status">
          @if (pausa.encerrada(); as exercicio) {
            Pausa encerrada: {{ exercicio }}.
          }
        </p>
      } @else {
        <ui-empty-state
          heading="Nenhuma ficha ativa"
          description="Quando o professor liberar o seu treino, ele aparece aqui."
        />
      }
    </app-tela>

    @if (vendo(); as linha) {
      <ui-modal [open]="true" (openChange)="vendo.set(null)" [heading]="linha.nome">
        @if (linha.videoUrl) {
          <ui-video-embed [video]="linha.videoUrl" [title]="linha.nome" />
        }
      </ui-modal>
    }

    @if (mudando(); as linha) {
      <ui-modal [open]="true" (openChange)="mudando.set(null)" [heading]="linha.nome">
        <form class="pilha" appKeyboardSafe novalidate (submit)="salvarCarga($event, campo.value)">
          <div class="tipos" role="group" aria-label="Tipo de carga">
            <button
              type="button"
              class="chip"
              [attr.aria-pressed]="!noPesoDoCorpo()"
              (click)="noPesoDoCorpo.set(false)"
            >
              Em kg
            </button>
            <button
              type="button"
              class="chip"
              [attr.aria-pressed]="noPesoDoCorpo()"
              (click)="noPesoDoCorpo.set(true)"
            >
              Peso do corpo
            </button>
          </div>
          <label class="rotulo" for="carga">
            {{ noPesoDoCorpo() ? 'Peso do corpo + kg (opcional)' : 'Carga em kg' }}
          </label>
          <input
            #campo
            id="carga"
            class="campo peso"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            enterkeyhint="done"
            [placeholder]="noPesoDoCorpo() ? '0' : ''"
            [value]="
              linha.cargaKg === null || (linha.pesoDoCorpo && !linha.cargaKg)
                ? ''
                : emTexto(linha.cargaKg)
            "
          />
          @if (noPesoDoCorpo()) {
            <p class="recado apagado">Com anilha ou colete, informe só o peso extra.</p>
          }
          @if (erro(); as texto) {
            <p class="recado recado--erro" role="alert">{{ texto }}</p>
          }
          <button type="submit" class="botao botao--acento botao--grande" [disabled]="salvando()">
            Salvar carga
          </button>
        </form>
      </ui-modal>
    }

    @if (linhaTrocando(); as linha) {
      <ui-modal [open]="true" (openChange)="trocando.set(null)" heading="Alternativas">
        <p class="recado">
          Máquina ocupada? Troque <b>{{ linha.original }}</b> só no treino de hoje. Amanhã volta o
          original.
        </p>
        @if (linha.feito) {
          <p class="recado apagado" role="status">Desmarque o exercício para trocar.</p>
        }
        @if (linha.alternativas.length) {
          <ul class="opcoes" aria-label="Exercícios alternativos">
            @for (opcao of linha.alternativas; track opcao.nome) {
              <li>
                <button
                  type="button"
                  class="opcao"
                  [attr.aria-pressed]="opcao.nome === linha.nome"
                  [disabled]="linha.feito"
                  (click)="trocar(linha, opcao)"
                >
                  <span class="opcao__texto">
                    <span class="opcao__nome">{{ opcao.nome }}</span>
                    <br />
                    <span class="opcao__meta">{{ detalhe(opcao) }}</span>
                  </span>
                  <span class="opcao__carga">{{ cargaDa(opcao) }}</span>
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="recado apagado">
            Ainda não há alternativas para este exercício. Peça ao seu professor.
          </p>
        }
        @if (linha.noLugarDe) {
          <button
            type="button"
            class="botao voltar"
            [disabled]="linha.feito"
            (click)="voltar(linha)"
          >
            Voltar ao original ({{ linha.original }})
          </button>
        }
      </ui-modal>
    }

    <ui-modal [(open)]="finalizando" heading="Finalizar treino?">
      <p class="recado">
        Os exercícios que faltam ({{ store.progresso().total - store.progresso().feitos }}) serão
        marcados como feitos.
      </p>
      <button footer type="button" class="botao" (click)="finalizando.set(false)">Cancelar</button>
      <button footer type="button" class="botao botao--acento" (click)="finalizar()">
        Finalizar
      </button>
    </ui-modal>

    @if (desmarcando(); as linha) {
      <ui-modal [open]="true" (openChange)="desmarcando.set(null)" heading="Desmarcar exercício?">
        <p class="recado">
          O treino de hoje deixa de contar como concluído e a nota de esforço é apagada.
        </p>
        <button footer type="button" class="botao" (click)="desmarcando.set(null)">Cancelar</button>
        <button footer type="button" class="botao botao--acento" (click)="desmarcar(linha.nome)">
          Desmarcar
        </button>
      </ui-modal>
    }

    <ui-modal [(open)]="comemorando" heading="Parabéns!">
      <div class="festa">
        @for (confete of confetes; track confete) {
          <span
            class="confete"
            aria-hidden="true"
            [style.left.%]="confete * 7 + 2"
            [style.animation-delay.ms]="(confete % 5) * 120"
          ></span>
        }
        <div class="trofeu" aria-hidden="true">🏆</div>
        <p class="recado">
          Você fez os {{ store.progresso().total }} exercícios do treino
          {{ store.selecionado()?.foco }}.
        </p>
      </div>
      <!-- Um elemento por bloco: com dois, o Angular não os leva para o rodapé do modal. -->
      @if (!store.concluido()) {
        <button footer type="button" class="botao" (click)="comemorando.set(false)">
          Agora não
        </button>
      }
      @if (!store.concluido()) {
        <button footer type="button" class="botao botao--acento" (click)="avaliar()">
          Avaliar o esforço
        </button>
      } @else {
        <button footer type="button" class="botao botao--acento" (click)="comemorando.set(false)">
          Fechar
        </button>
      }
    </ui-modal>

    <ui-modal [(open)]="avaliando" heading="Como foi o esforço?">
      <p class="recado">De 0 (muito leve) a 10 (no limite).</p>
      <br />
      <div class="notas" role="group" aria-label="Nota de esforço">
        @for (nota of notas; track nota) {
          <button type="button" class="botao" (click)="concluir(nota)">{{ nota }}</button>
        }
      </div>
    </ui-modal>
  `,
})
export class TreinoPage implements OnInit {
  protected readonly tutorial = TUTORIAL;
  protected readonly store = inject(TreinoStore);
  protected readonly notas = NOTAS;
  protected readonly vendo = signal<LinhaDoTreino | null>(null);
  protected readonly avaliando = signal(false);
  protected readonly finalizando = signal(false);
  protected readonly comemorando = signal(false);
  protected readonly desmarcando = signal<LinhaDoTreino | null>(null);
  protected readonly confetes = CONFETES;
  protected readonly pausa = inject(Pausa);
  protected readonly mudando = signal<LinhaDoTreino | null>(null);
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly noPesoDoCorpo = signal(false);
  /** O exercício da ficha (original) com a janela de alternativas aberta. */
  protected readonly trocando = signal<string | null>(null);
  protected readonly linhaTrocando = computed(() => {
    const original = this.trocando();
    return this.store.linhas().find((linha) => linha.original === original) ?? null;
  });

  ngOnInit(): void {
    void this.store.recurso.carregar();
  }

  /** Alterna. Só pede confirmação para desfazer um treino já concluído. */
  protected marcar(linha: LinhaDoTreino): void {
    if (!linha.feito) {
      void this.store.marcar(linha.nome);
      if (!this.store.proximo()) {
        this.comemorando.set(true);
      }
    } else if (this.store.concluido() || !this.store.proximo()) {
      this.desmarcando.set(linha);
    } else {
      this.desmarcar(linha.nome);
    }
  }

  protected desmarcar(nome: string): void {
    this.desmarcando.set(null);
    void this.store.desmarcar(nome);
  }

  protected pedirParaFinalizar(): void {
    if (this.store.proximo()) {
      this.finalizando.set(true);
    } else {
      this.avaliando.set(true);
    }
  }

  protected finalizar(): void {
    this.finalizando.set(false);
    void this.store.marcarRestantes();
    this.comemorando.set(true);
  }

  protected avaliar(): void {
    this.comemorando.set(false);
    this.avaliando.set(true);
  }

  /** "0:59" enquanto o exercício está em pausa. */
  protected emPausa(nome: string): string | null {
    const atual = this.pausa.atual();
    if (atual?.exercicio !== nome) {
      return null;
    }
    const segundos = String(atual.restante % 60).padStart(2, '0');
    return `${Math.floor(atual.restante / 60)}:${segundos}`;
  }

  protected emTexto(cargaKg: number): string {
    return String(cargaKg).replace('.', ',');
  }

  protected editarCarga(linha: LinhaDoTreino): void {
    this.erro.set(null);
    this.noPesoDoCorpo.set(linha.pesoDoCorpo);
    this.mudando.set(linha);
  }

  /** "Halteres · Peito · do professor" */
  protected detalhe(opcao: Alternativa): string {
    return [
      opcao.equipamento,
      opcao.grupoMuscular,
      opcao.sugeridaPeloProfessor ? 'do professor' : null,
    ]
      .filter((parte): parte is string => parte !== null)
      .join(' · ');
  }

  protected cargaDa(opcao: Alternativa): string {
    return opcao.cargaKg === null && !opcao.pesoDoCorpo ? '' : textoDaCarga(opcao);
  }

  protected trocar(linha: LinhaDoTreino, opcao: Alternativa): void {
    this.store.trocar(linha.original, opcao.nome);
    this.trocando.set(null);
  }

  protected voltar(linha: LinhaDoTreino): void {
    this.store.voltarAoOriginal(linha.original);
    this.trocando.set(null);
  }

  protected async salvarCarga(evento: Event, texto: string): Promise<void> {
    evento.preventDefault();
    const linha = this.mudando();
    const pesoDoCorpo = this.noPesoDoCorpo();
    // No peso do corpo o campo é o adicional e pode ficar vazio.
    const digitado = texto.trim() || (pesoDoCorpo ? '0' : '');
    const cargaKg = Number(digitado.replace(',', '.'));
    if (!linha || this.salvando()) {
      return;
    }
    if (!CARGA_VALIDA.test(digitado) || cargaKg > 1000) {
      this.erro.set(
        pesoDoCorpo
          ? 'Digite o peso extra em kg, de 0 a 1000, ou deixe vazio.'
          : 'Digite a carga em kg, de 0 a 1000.',
      );
      return;
    }
    this.salvando.set(true);
    try {
      await this.store.mudarCarga(linha, cargaKg, pesoDoCorpo);
      this.mudando.set(null);
    } catch (erro) {
      this.erro.set(mensagemDoErro(erro, { 404: 'Este exercício saiu da sua ficha.' }));
    } finally {
      this.salvando.set(false);
    }
  }

  protected concluir(nota: number): void {
    this.avaliando.set(false);
    void this.store.concluir(nota);
  }
}

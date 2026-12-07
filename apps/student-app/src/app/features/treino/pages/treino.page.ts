import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KeyboardSafe } from '@gymos/shared-forms';
import { type ConfiguracaoDeTutorial, EmptyState, Modal, VideoEmbed } from '@gymos/ui';
import { Tela } from '../../../core/componentes/tela';
import { mensagemDoErro } from '../../../core/mensagem-da-api';
import { Pausa } from '../data-access/pausa';
import { type LinhaDoTreino, TreinoStore } from '../data-access/treino.store';

const NOTAS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const CONFETES = Array.from({ length: 14 }, (_, indice) => indice);
const CARGA_VALIDA = /^\d{1,4}([.,]\d{1,2})?$/;

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'abas', numero: 1, texto: 'Escolha o treino da ficha' },
    { alvo: 'andamento', numero: 2, texto: 'Quanto já foi feito hoje' },
    { alvo: 'lista', numero: 3, texto: 'Toque no número ao concluir' },
    { alvo: 'seguir', numero: 4, texto: 'Siga para o próximo' },
  ],
};

@Component({
  selector: 'app-treino-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, KeyboardSafe, Modal, RouterLink, VideoEmbed, Tela],
  providers: [TreinoStore],
  styles: `
    .abas {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .abas button {
      flex: none;
      padding: 9px 14px;
      border: 1px solid var(--border);
      border-radius: 20px;
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 13px var(--font);
      white-space: nowrap;
      cursor: pointer;
    }
    .abas button[aria-pressed='true'] {
      border-width: 0;
      background: var(--ink);
      color: var(--on-ink);
    }
    .foco {
      margin-top: 4px;
      font-size: 20px;
      font-weight: var(--font-weight-bold);
    }
    .progresso {
      margin-top: 2px;
      font-size: 13px;
      color: var(--nav-card-fg);
    }
    .trilho {
      height: 8px;
      margin-top: 12px;
      border-radius: 4px;
      background: var(--trilho-escuro);
    }
    .trilho div {
      height: 8px;
      border-radius: 4px;
      background: var(--accent);
    }
    .lista {
      padding: 6px 16px;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      column-gap: 12px;
      padding: 10px 0;
    }
    .cabecalho {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .finalizar {
      flex: none;
      min-height: 44px;
      margin: -6px -4px 0 0;
      padding: 0 14px;
      border: 1px solid currentcolor;
      border-radius: 22px;
      background: none;
      color: inherit;
      font: var(--font-weight-bold) 12px var(--font);
      cursor: pointer;
    }
    .carga {
      margin: -10px -6px;
      padding: 10px 6px;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-decoration: underline dotted;
      text-underline-offset: 3px;
      cursor: pointer;
    }
    .extras {
      display: flex;
      flex-basis: 100%;
      gap: 8px;
      margin-top: 8px;
      padding-left: 46px;
    }
    .extra {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0 14px;
      border: 1px solid var(--border);
      border-radius: 22px;
      background: none;
      color: var(--ink);
      font: var(--font-weight-semibold) 12px var(--font);
      font-variant-numeric: tabular-nums;
      text-decoration: none;
      cursor: pointer;
    }
    .extra--contando {
      border-color: var(--ink);
      background: var(--ink);
      color: var(--on-ink);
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
    .festa .trofeu {
      font-size: 48px;
      line-height: 1.2;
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
      background: var(--chart-5);
    }
    .confete:nth-of-type(3n + 1) {
      background: var(--ink);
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
      width: 34px;
      height: 34px;
      padding: 0;
      border: 2px solid var(--border);
      border-radius: 50%;
      background: none;
      color: var(--muted);
      font: var(--font-weight-bold) 13px var(--font);
      cursor: pointer;
    }
    .marca--feito {
      width: 30px;
      height: 30px;
      border: 0;
      background: var(--accent);
      color: var(--accent-contrast);
      font-size: 14px;
      cursor: default;
    }
    .dados {
      flex: 1;
      min-width: 0;
    }
    .nome {
      font-size: 15px;
      font-weight: var(--font-weight-bold);
    }
    .video {
      display: inline-flex;
      align-items: center;
      min-height: 38px;
      padding: 0 12px;
      border: 1px solid var(--ink);
      border-radius: 18px;
      background: none;
      color: var(--ink);
      font: var(--font-weight-bold) 12px var(--font);
      cursor: pointer;
    }
    .principal {
      position: sticky;
      bottom: max(8px, var(--teclado-altura, 0px));
      min-height: 52px;
      font-size: 16px;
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
              (click)="store.escolher(opcao.nome)"
            >
              {{ opcao.nome }}: {{ opcao.foco }}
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
            @if (store.proximo()) {
              <button type="button" class="finalizar" (click)="finalizando.set(true)">
                Finalizar treino
              </button>
            }
          </div>
          <div class="progresso" role="status">
            {{ store.progresso().feitos }} de {{ store.progresso().total }} exercícios feitos
          </div>
          <div class="trilho" aria-hidden="true">
            <div [style.width.%]="store.progresso().percentual"></div>
          </div>
        </section>

        <section class="cartao lista" data-tutorial="lista">
          <ul class="itens">
            @for (linha of store.linhas(); track linha.nome) {
              <li>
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
                  <div class="apagado">
                    {{ linha.series }} ·
                    <button
                      type="button"
                      class="carga"
                      [attr.aria-label]="'Alterar carga de ' + linha.nome + ': ' + linha.carga"
                      (click)="editarCarga(linha)"
                    >
                      {{ linha.carga }}
                    </button>
                  </div>
                </div>
                @if (linha.videoUrl) {
                  <button type="button" class="video" (click)="vendo.set(linha)">Vídeo</button>
                }
                <div class="extras">
                  @if (emPausa(linha.nome); as tempo) {
                    <button
                      type="button"
                      class="extra extra--contando"
                      [attr.aria-label]="'Cancelar a pausa de ' + linha.nome"
                      (click)="pausa.cancelar()"
                    >
                      <span role="timer">{{ tempo }}</span>&nbsp;· Cancelar
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="extra"
                      [attr.aria-label]="'Pausa de 1 minuto em ' + linha.nome"
                      (click)="pausa.iniciar(linha.nome)"
                    >
                      Pausa 1 min
                    </button>
                  }
                  <a
                    class="extra"
                    [routerLink]="['/treino/evolucao', linha.nome]"
                    [attr.aria-label]="'Evolução de ' + linha.nome"
                    >Evolução</a
                  >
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

        @if (!store.concluido()) {
          <button
            type="button"
            class="botao botao--acento botao--largo principal"
            data-tutorial="seguir"
            (click)="seguir()"
          >
            {{
              !store.proximo()
                ? 'Concluir treino'
                : store.progresso().feitos === 0
                  ? 'Começar treino'
                  : 'Continuar treino'
            }}
          </button>
        }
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

    <ui-modal [(open)]="fazendo" heading="Próximo exercício">
      @if (store.proximo(); as linha) {
        <div class="pilha">
          <div>
            <div class="destaque">{{ linha.nome }}</div>
            <div class="apagado">{{ linha.resumo }}</div>
          </div>
          @if (linha.videoUrl) {
            <ui-video-embed [video]="linha.videoUrl" [title]="linha.nome" />
          }
          <button type="button" class="botao botao--acento" (click)="feito(linha.nome)">
            Marcar como feito
          </button>
          @if (store.progresso().feitos > 0) {
            <button type="button" class="botao" (click)="pedirEsforco()">Concluir treino</button>
          }
        </div>
      }
    </ui-modal>

    @if (mudando(); as linha) {
      <ui-modal [open]="true" (openChange)="mudando.set(null)" [heading]="linha.nome">
        <form class="pilha" appKeyboardSafe novalidate (submit)="salvarCarga($event, campo.value)">
          <label class="rotulo" for="carga">Carga em kg</label>
          <input
            #campo
            id="carga"
            class="campo"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            enterkeyhint="done"
            [value]="linha.cargaKg === null ? '' : emTexto(linha.cargaKg)"
          />
          @if (erro(); as texto) {
            <p class="recado recado--erro" role="alert">{{ texto }}</p>
          }
          <button type="submit" class="botao botao--acento" [disabled]="salvando()">
            Salvar carga
          </button>
        </form>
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
  protected readonly fazendo = signal(false);
  protected readonly avaliando = signal(false);
  protected readonly finalizando = signal(false);
  protected readonly comemorando = signal(false);
  protected readonly confetes = CONFETES;
  protected readonly pausa = inject(Pausa);
  protected readonly mudando = signal<LinhaDoTreino | null>(null);
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);

  ngOnInit(): void {
    void this.store.recurso.carregar();
  }

  protected seguir(): void {
    if (this.store.proximo()) {
      this.fazendo.set(true);
    } else {
      this.avaliando.set(true);
    }
  }

  protected feito(nome: string): void {
    void this.store.marcar(nome);
    if (!this.store.proximo()) {
      this.fazendo.set(false);
      this.comemorando.set(true);
    }
  }

  protected marcar(linha: LinhaDoTreino): void {
    if (!linha.feito) {
      this.feito(linha.nome);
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
    this.mudando.set(linha);
  }

  protected async salvarCarga(evento: Event, texto: string): Promise<void> {
    evento.preventDefault();
    const linha = this.mudando();
    const digitado = texto.trim();
    const cargaKg = Number(digitado.replace(',', '.'));
    if (!linha || this.salvando()) {
      return;
    }
    if (!CARGA_VALIDA.test(digitado) || cargaKg > 1000) {
      this.erro.set('Digite a carga em kg, de 0 a 1000.');
      return;
    }
    this.salvando.set(true);
    try {
      await this.store.mudarCarga(linha.nome, cargaKg);
      this.mudando.set(null);
    } catch (erro) {
      this.erro.set(mensagemDoErro(erro, { 404: 'Este exercício saiu da sua ficha.' }));
    } finally {
      this.salvando.set(false);
    }
  }

  protected pedirEsforco(): void {
    this.fazendo.set(false);
    this.avaliando.set(true);
  }

  protected concluir(nota: number): void {
    this.avaliando.set(false);
    void this.store.concluir(nota);
  }
}

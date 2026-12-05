import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { type ConfiguracaoDeTutorial, EmptyState, Modal, VideoEmbed } from '@gymos/ui';
import { Tela } from '../../../core/componentes/tela';
import { type LinhaDoTreino, TreinoStore } from '../data-access/treino.store';

const NOTAS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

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
  imports: [EmptyState, Modal, VideoEmbed, Tela],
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
      align-items: center;
      gap: 12px;
      padding: 10px 0;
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
          <div class="rotulo">
            {{ store.ehODeHoje() ? 'Treino de hoje' : 'Treino ' + treino.nome }}
          </div>
          <div class="foco">{{ treino.foco }}</div>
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
                  (click)="store.marcar(linha.nome)"
                >
                  {{ linha.feito ? '✓' : linha.numero }}
                </button>
                <div class="dados">
                  <div class="nome">{{ linha.nome }}</div>
                  <div class="apagado">{{ linha.resumo }}</div>
                </div>
                @if (linha.videoUrl) {
                  <button type="button" class="video" (click)="vendo.set(linha)">Vídeo</button>
                }
              </li>
            }
          </ul>
        </section>

        @if (store.pendentes() > 0) {
          <p class="recado apagado" role="status">
            Guardado no aparelho. Enviamos quando a conexão voltar.
          </p>
        }

        @if (store.concluido()) {
          <p class="recado" role="status">Treino concluído. Bom trabalho!</p>
        } @else {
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
      this.avaliando.set(true);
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

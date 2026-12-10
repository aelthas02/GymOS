import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import {
  Button,
  ErrorState,
  NoPermissionState,
  PageHeader,
  Skeleton,
  TutorialOverlay,
} from '@gymos/ui';
import { type AlunoEncontrado, BuscaRapida } from '../../../core/componentes/busca-rapida';
import { AuthStore } from '../../../core/sessao/auth.store';
import { FrequenciaPorHorario } from '../components/frequencia-por-horario';
import { HojeNaAcademiaCartao } from '../components/hoje-na-academia';
import { PrecisaDeAtencao } from '../components/precisa-de-atencao';
import { InicioStore, type PendenciaDoInicio } from '../data-access/inicio.store';
import { dataPorExtenso, saudacao } from '../utils/apresentacao';
import { TUTORIAL_DO_INICIO } from '../utils/tutorial';

/** Início (`/inicio`, `Main.html`). */
@Component({
  selector: 'app-inicio-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [InicioStore],
  imports: [
    PageHeader,
    Button,
    Permission,
    BuscaRapida,
    FrequenciaPorHorario,
    PrecisaDeAtencao,
    HojeNaAcademiaCartao,
    Skeleton,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
  ],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    ui-tutorial-overlay {
      display: contents;
    }
    .atalhos {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
    }
    app-busca-rapida {
      width: 250px;
    }
    .atalhos ::ng-deep ui-button button {
      min-height: 44px;
    }
    .linha {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      align-items: flex-start;
    }
    app-precisa-de-atencao {
      flex: 2 1 460px;
    }
    app-hoje-na-academia {
      flex: 1 1 300px;
    }
    .espera {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
  `,
  template: `
    <div data-tutorial="cabecalho">
      <ui-page-header
        [heading]="titulo()"
        [subtitle]="subtitulo()"
        (helpClick)="tutorialAberto.set(true)"
      >
        <div actions class="atalhos">
          @if (podeBuscar) {
            <app-busca-rapida
              rotulo="Buscar aluno ou lead"
              [comLeads]="true"
              (escolhido)="abrirAluno($event)"
            />
          }
          @if (podeVerMeusAlunos) {
            <ui-button variant="outline" (click)="meusAlunos()">Meus alunos</ui-button>
          }
          <ui-button *appPermission="'alunos:criar'" (click)="novoAluno()">Novo aluno</ui-button>
        </div>
      </ui-page-header>
    </div>

    @switch (store.estado()) {
      @case ('carregando') {
        <div class="espera" aria-busy="true">
          @for (linha of linhasDeEspera; track linha) {
            <ui-skeleton height="56px" />
          }
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar o Início"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        @if (store.hoje()?.frequenciaPorHorario; as frequencia) {
          <app-frequencia-por-horario data-tutorial="frequencia" [frequencia]="frequencia" />
        }
        <div class="linha">
          <app-precisa-de-atencao
            data-tutorial="pendencias"
            [pendencias]="store.pendencias()"
            (resolver)="resolver($event)"
          />
          @if (blocoDeHoje(); as hoje) {
            <app-hoje-na-academia data-tutorial="hoje" [hoje]="hoje" />
          }
        </div>
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class InicioPage {
  protected readonly store = inject(InicioStore);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  private readonly permissoes = inject(PERMISSION_CHECKER);
  protected readonly podeBuscar = this.permissoes.pode('alunos:ver');
  /** Atalho do professor (quem edita treinos e vê alunos). */
  protected readonly podeVerMeusAlunos = this.podeBuscar && this.permissoes.pode('treinos:editar');
  protected readonly tutorial = TUTORIAL_DO_INICIO;
  protected readonly tutorialAberto = signal(false);
  protected readonly linhasDeEspera = [1, 2, 3, 4];
  private readonly agora = new Date();

  protected readonly titulo = computed(() => {
    const nome = this.auth.perfil()?.nome?.split(' ')[0];
    return nome ? `${saudacao(this.agora)}, ${nome}` : saudacao(this.agora);
  });

  protected readonly subtitulo = computed(() => {
    const unidade = this.store.hoje()?.unidadeNome;
    const data = `${dataPorExtenso(this.agora)}.`;
    return unidade ? `${data} ${unidade}.` : data;
  });

  /** Sem provedor ativo, o bloco "Hoje na academia" não aparece. */
  protected readonly blocoDeHoje = computed(() => {
    const hoje = this.store.hoje();
    return hoje && hoje.indicadores.length + hoje.listas.length + hoje.etiquetas.length > 0
      ? hoje
      : null;
  });

  constructor() {
    this.store.carregar();
  }

  protected resolver({ acao }: PendenciaDoInicio): void {
    void this.router.navigate([acao.rota], { queryParams: acao.parametros });
  }

  protected abrirAluno(aluno: AlunoEncontrado): void {
    if (aluno.lead) {
      void this.router.navigate(['/crm'], { queryParams: { lead: aluno.id } });
      return;
    }
    void this.router.navigate(['/alunos', aluno.id, 'acompanhamento']);
  }

  protected meusAlunos(): void {
    void this.router.navigate(['/alunos', 'meus']);
  }

  protected novoAluno(): void {
    void this.router.navigate(['/alunos', 'novo']);
  }
}

import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  afterNextRender,
  ElementRef,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import { Badge, Button, ToastService } from '@gymos/ui';
import type { Observable } from 'rxjs';
import { RedesStore } from '../data-access/redes.store';
import {
  type Canal,
  type Conexao,
  NOMES_DOS_CANAIS,
  SITUACOES_DA_CONEXAO,
} from '../utils/apresentacao';
import { mensagemDaApi } from '../utils/erros';
import { CartaoDoBloco } from './cartao-do-bloco';
import { ESTILOS_DOS_CAMPOS } from './estilos';

const ehCanal = (valor: string | null): valor is Canal =>
  valor !== null && Object.hasOwn(NOMES_DOS_CANAIS, valor);

/** "Redes sociais e WhatsApp": conectar, desconectar e "Concluir conexão". Não exige o Marketing. */
@Component({
  selector: 'app-bloco-redes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [RedesStore],
  imports: [Badge, Button, CartaoDoBloco],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      :host {
        display: block;
      }
      .redes {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
      }
      .rede {
        display: flex;
        flex: 1 1 260px;
        flex-direction: column;
        align-items: flex-start;
        gap: 10px;
        min-width: 0;
        padding: 16px;
        border: 1px solid var(--border);
        border-radius: 14px;
      }
      .rede ui-badge {
        margin-top: 1px;
      }
      .rede__conta {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
      }
      .rede__letra {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: 38px;
        height: 38px;
        border-radius: var(--radius-control);
        background: var(--badge-off-bg);
        font-weight: var(--font-weight-bold);
      }
      .rede__nome {
        font-size: 15px;
      }
      .rede__detalhe {
        color: var(--muted);
        font-size: 12px;
        overflow-wrap: anywhere;
      }
    `,
  ],
  template: `
    <app-cartao-do-bloco
      titulo="Redes sociais e WhatsApp"
      subtitulo="Contas usadas no módulo Marketing"
      [podeEditar]="podeEditar"
      [estado]="store.conexoes.estado()"
      (salvar)="avisarQueValeNaHora()"
      (tentarDeNovo)="store.conexoes.carregar()"
    >
      <div class="redes">
        @for (rede of redes(); track rede.canal) {
          <div class="rede" role="group" [attr.aria-label]="rede.nome">
            <div class="rede__conta">
              <span class="rede__letra" aria-hidden="true">{{ rede.letra }}</span>
              <div>
                <b class="rede__nome">{{ rede.nome }}</b>
                <div class="rede__detalhe">{{ rede.conta }}</div>
              </div>
            </div>
            <ui-badge [variant]="rede.situacao.tom">{{ rede.situacao.rotulo }}</ui-badge>
            @if (podeEditar) {
              <ui-button
                [variant]="rede.situacao.variante"
                [loading]="store.processando() === rede.canal"
                [disabled]="store.processando() !== null"
                (click)="agir(rede.canal, rede.situacao.acao)"
              >
                {{ rede.situacao.rotuloDaAcao }}
              </ui-button>
            }
          </div>
        }
      </div>
      <p class="texto">
        Usadas no módulo Marketing para publicar e enviar mensagens. A conexão é feita pelo login
        oficial de cada rede, e a academia pode desconectar a qualquer momento.
      </p>
    </app-cartao-do-bloco>
  `,
})
export class BlocoRedes {
  protected readonly store = inject(RedesStore);
  private readonly toast = inject(ToastService);
  private readonly documento = inject(DOCUMENT);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode(
    'configuracoes.redes-sociais:editar',
  );

  protected readonly redes = computed(() =>
    (this.store.conexoes.dados() ?? []).map((conexao) => ({
      canal: conexao.canal,
      nome: NOMES_DOS_CANAIS[conexao.canal],
      letra: NOMES_DOS_CANAIS[conexao.canal].charAt(0),
      conta: conexao.contaNome ?? 'Nenhuma conta conectada',
      situacao: SITUACOES_DA_CONEXAO[conexao.estado],
    })),
  );

  constructor() {
    this.store.conexoes.carregar();
    this.receberRetornoDaMeta();
    // "Conectar redes sociais" do Marketing chega com `#redes`.
    if (this.rota.snapshot.fragment === 'redes') {
      const bloco = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
      afterNextRender(() => bloco.scrollIntoView?.({ block: 'start' }));
    }
  }

  protected avisarQueValeNaHora(): void {
    this.toast.show({
      message: 'Nada pendente: conectar e desconectar valem na hora.',
      tone: 'info',
    });
  }

  protected agir(canal: Canal, acao: 'conectar' | 'concluir' | 'desconectar'): void {
    if (acao === 'conectar') {
      const destino = new URL('/configuracoes', this.documento.location.origin);
      destino.searchParams.set('canal', canal);
      this.store.conectar(canal, destino.toString()).subscribe({
        next: ({ conexao, urlDoFluxo }) => {
          this.store.trocar(conexao);
          this.documento.location.assign(urlDoFluxo);
        },
        error: (falha: unknown) => this.avisarFalha(falha, 'Não foi possível abrir a conexão.'),
      });
      return;
    }
    if (acao === 'concluir') {
      this.aplicar(this.store.concluir(canal), 'Não foi possível concluir a conexão.', (conexao) =>
        conexao.estado === 'verificacao_pendente'
          ? 'A verificação ainda não terminou na Meta.'
          : `${NOMES_DOS_CANAIS[canal]} conectado.`,
      );
      return;
    }
    this.aplicar(
      this.store.desconectar(canal),
      'Não foi possível desconectar.',
      () => `${NOMES_DOS_CANAIS[canal]} desconectado.`,
    );
  }

  /** O fluxo oficial devolve o usuário com `?canal=&code=&state=`; o código vai à API uma vez. */
  private receberRetornoDaMeta(): void {
    const parametros = this.rota.snapshot.queryParamMap;
    const canal = parametros.get('canal');
    const codigo = parametros.get('code');
    const state = parametros.get('state');
    if (!this.podeEditar || !ehCanal(canal) || !codigo || !state) {
      return;
    }
    void this.router.navigate([], { relativeTo: this.rota, queryParams: {}, replaceUrl: true });
    this.aplicar(
      this.store.retorno(canal, codigo, state),
      'Não foi possível concluir a conexão.',
      (conexao) =>
        conexao.estado === 'conectado'
          ? `${NOMES_DOS_CANAIS[canal]} conectado.`
          : 'Verificação pendente na Meta.',
      () => this.store.conexoes.carregar(),
    );
  }

  private aplicar(
    acao: Observable<Conexao>,
    falhaPadrao: string,
    aviso: (conexao: Conexao) => string,
    depois: () => void = () => undefined,
  ): void {
    acao.subscribe({
      next: (conexao) => {
        this.store.trocar(conexao);
        this.toast.show({
          message: aviso(conexao),
          tone: conexao.estado === 'verificacao_pendente' ? 'info' : 'success',
        });
        depois();
      },
      error: (falha: unknown) => this.avisarFalha(falha, falhaPadrao),
    });
  }

  private avisarFalha(falha: unknown, padrao: string): void {
    this.toast.show({ message: mensagemDaApi(falha, padrao), tone: 'error' });
  }
}

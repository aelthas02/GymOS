import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { Modal, Toggle } from '@gymos/ui';
import { firstValueFrom } from 'rxjs';
import { Tela } from '../../../core/componentes/tela';
import { diaCompleto, diaEmSaoPaulo } from '../../../core/datas';
import { mensagemDoErro } from '../../../core/mensagem-da-api';
import { AlterarSenha } from '../components/alterar-senha';
import { criarRecurso } from '../../../core/recurso';

type Finalidade = Schemas['DecidirConsentimentoDto']['finalidade'];

const CONSENTIMENTOS: Record<string, string> = {
  marketing: 'Receber ofertas e novidades da academia',
  dados_de_saude: 'Uso dos meus dados de saúde',
  biometria: 'Uso da minha biometria na catraca',
};

const mascararCpf = (cpf: string): string => `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`;

/**
 * Meus dados (sem tela de referência): dados, troca da própria senha (E3), consentimentos e direitos
 * do titular (T13c).
 */
@Component({
  selector: 'app-meus-dados-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal, Toggle, Tela, AlterarSenha],
  styles: `
    dl {
      margin: 8px 0 0;
    }
    dt {
      font-size: 14px;
      line-height: 20px;
      color: var(--muted);
    }
    dd {
      margin: 0 0 12px;
      font-size: 16px;
      line-height: 24px;
      font-weight: var(--font-weight-semibold);
      overflow-wrap: anywhere;
    }
    .consentimentos {
      margin-top: 8px;
    }
    li {
      padding: 8px 0;
      text-align: left;
    }
    li:first-child {
      border-top: 0;
    }
  `,
  template: `
    <app-tela
      titulo="Meus dados"
      voltar="/mais"
      [estado]="recurso.estado()"
      (tentar)="recurso.carregar()"
    >
      @if (recado(); as recado) {
        <p class="cartao recado" [class.recado--erro]="recado.erro" role="status">
          {{ recado.texto }}
        </p>
      }
      @if (dados(); as dados) {
        <section class="cartao" aria-label="Dados pessoais">
          <div class="rotulo">Dados pessoais</div>
          <dl>
            @for (item of dados.itens; track item.nome) {
              <dt>{{ item.nome }}</dt>
              <dd>{{ item.valor }}</dd>
            }
          </dl>
          <p class="recado apagado">Para corrigir um dado, fale com a recepção.</p>
        </section>

        <app-alterar-senha />

        <section class="cartao" aria-label="Consentimentos">
          <div class="rotulo">Consentimentos</div>
          <ul class="itens consentimentos">
            @for (item of dados.consentimentos; track item.finalidade) {
              <li>
                <ui-toggle
                  [label]="item.rotulo"
                  [checked]="item.aceito"
                  [disabled]="ocupado()"
                  (checkedChange)="decidir(item.finalidade, $event)"
                />
              </li>
            }
          </ul>
        </section>

        <section class="cartao pilha" aria-label="Meus direitos">
          <div class="rotulo">Meus direitos (LGPD)</div>
          <button type="button" class="botao" [disabled]="ocupado()" (click)="exportar()">
            Baixar meus dados
          </button>
          @if (dados.pedidoEm) {
            <p class="recado" role="status">
              Pedido de exclusão enviado em {{ dados.pedidoEm }}. A academia vai responder.
            </p>
          } @else {
            <button type="button" class="botao" (click)="confirmando.set(true)">
              Pedir exclusão dos meus dados
            </button>
          }
        </section>
      }
    </app-tela>

    <ui-modal [(open)]="confirmando" heading="Excluir os meus dados?">
      <p class="recado">
        A academia recebe o pedido e apaga os seus dados. O que a lei manda guardar, como notas e
        pagamentos, fica sem a sua identificação.
      </p>
      <button footer type="button" class="botao" (click)="confirmando.set(false)">Cancelar</button>
      <button
        footer
        type="button"
        class="botao botao--escuro"
        [disabled]="ocupado()"
        (click)="pedirExclusao()"
      >
        Enviar pedido
      </button>
    </ui-modal>
  `,
})
export class MeusDadosPage implements OnInit {
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly recurso = criarRecurso(() => this.api.get('/api/app/meus-dados'));
  protected readonly ocupado = signal(false);
  protected readonly confirmando = signal(false);
  protected readonly recado = signal<{ texto: string; erro: boolean } | null>(null);

  protected readonly dados = computed(() => {
    const dados = this.recurso.dados();
    if (!dados) {
      return null;
    }
    return {
      itens: [
        { nome: 'Nome', valor: dados.nome },
        { nome: 'CPF', valor: mascararCpf(dados.cpf) },
        { nome: 'E-mail', valor: dados.email ?? 'Não informado' },
        { nome: 'Telefone', valor: dados.telefone ?? 'Não informado' },
        {
          nome: 'Nascimento',
          valor: dados.dataNascimento ? diaCompleto(dados.dataNascimento) : 'Não informado',
        },
      ],
      consentimentos: dados.consentimentos.map((item) => ({
        finalidade: item.finalidade as Finalidade,
        aceito: item.aceito,
        rotulo: CONSENTIMENTOS[item.finalidade] ?? item.finalidade,
      })),
      pedidoEm: dados.exclusaoSolicitadaEm
        ? diaCompleto(diaEmSaoPaulo(new Date(dados.exclusaoSolicitadaEm)))
        : null,
    };
  });

  ngOnInit(): void {
    void this.recurso.carregar();
  }

  protected decidir(finalidade: Finalidade, aceito: boolean): void {
    void this.executar(async () => {
      await firstValueFrom(
        this.api.put('/api/app/meus-dados/consentimentos', {
          finalidade,
          decisao: aceito ? 'aceite' : 'revogacao',
        }),
      );
    });
  }

  protected exportar(): void {
    void this.executar(async () => {
      const exportacao = await firstValueFrom(this.api.get('/api/app/meus-dados/exportacao'));
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(exportacao, null, 2)], { type: 'application/json' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'meus-dados.json';
      link.click();
      URL.revokeObjectURL(url);
      this.recado.set({ texto: 'Os seus dados foram baixados.', erro: false });
    });
  }

  protected pedirExclusao(): void {
    void this.executar(async () => {
      await firstValueFrom(this.api.post('/api/app/meus-dados/exclusao', undefined as never));
      this.confirmando.set(false);
    });
  }

  private async executar(acao: () => Promise<void>): Promise<void> {
    this.ocupado.set(true);
    this.recado.set(null);
    try {
      await acao();
    } catch (erro) {
      this.confirmando.set(false);
      this.recado.set({ texto: mensagemDoErro(erro), erro: true });
    }
    await this.recurso.carregar();
    this.ocupado.set(false);
  }
}

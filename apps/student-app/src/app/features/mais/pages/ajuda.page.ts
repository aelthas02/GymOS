import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, type OnInit } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { Icon, type IconName } from '@gymos/ui';
import { Tela } from '../../../core/componentes/tela';
import { criarRecurso } from '../../../core/recurso';
import { TenantStore } from '../../../core/tenant/tenant.store';

type Contatos = Schemas['ContatosDaAcademiaDto'];

interface Contato {
  icone: IconName;
  rotulo: string;
  valor: string;
  /** Sem link, o contato é só texto (horário). */
  link: string | null;
  /** Abre fora do app (WhatsApp, mapa, site, Instagram). */
  fora: boolean;
}

const PERGUNTAS = [
  {
    pergunta: 'Como entro na academia?',
    resposta:
      'No Início, toque em Check-in e aproxime o código do leitor. Ele muda sozinho e precisa de internet.',
  },
  {
    pergunta: 'O treino funciona sem internet?',
    resposta:
      'Sim. Abra o Treino uma vez com internet; depois, o que você marcar fica no aparelho e é enviado quando a conexão voltar.',
  },
  {
    pergunta: 'Como renovo, tranco ou pago o plano?',
    resposta: 'Em Mais, Meu plano. Lá também ficam os pagamentos e a segunda via.',
  },
  {
    pergunta: 'Como peço os meus dados ou a exclusão deles?',
    resposta: 'Em Mais, Meus dados.',
  },
];

/** `11999990000` → `(11) 99999-0000`. */
function telefoneLegivel(digitos: string): string {
  const corte = digitos.length > 10 ? 7 : 6;
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, corte)}-${digitos.slice(corte)}`;
}

function listaDeContatos(dados: Contatos): Contato[] {
  const lista: Contato[] = [];
  if (dados.whatsapp) {
    lista.push({
      icone: 'chat',
      rotulo: 'WhatsApp',
      valor: telefoneLegivel(dados.whatsapp),
      link: `https://wa.me/55${dados.whatsapp}`,
      fora: true,
    });
  }
  if (dados.telefone) {
    lista.push({
      icone: 'telefone',
      rotulo: 'Ligar',
      valor: telefoneLegivel(dados.telefone),
      link: `tel:+55${dados.telefone}`,
      fora: false,
    });
  }
  if (dados.email) {
    lista.push({
      icone: 'email',
      rotulo: 'E-mail',
      valor: dados.email,
      link: `mailto:${dados.email}`,
      fora: false,
    });
  }
  if (dados.endereco) {
    lista.push({
      icone: 'mapa',
      rotulo: 'Como chegar',
      valor: dados.endereco,
      link: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dados.endereco)}`,
      fora: true,
    });
  }
  if (dados.horario) {
    lista.push({
      icone: 'relogio',
      rotulo: 'Horário de funcionamento',
      valor: dados.horario,
      link: null,
      fora: false,
    });
  }
  if (dados.instagram) {
    lista.push({
      icone: 'instagram',
      rotulo: 'Instagram',
      valor: `@${dados.instagram}`,
      link: `https://instagram.com/${encodeURIComponent(dados.instagram)}`,
      fora: true,
    });
  }
  if (dados.site) {
    lista.push({
      icone: 'site',
      rotulo: 'Site',
      valor: dados.site.replace(/^https?:\/\//, '').replace(/\/$/, ''),
      link: dados.site,
      fora: true,
    });
  }
  return lista;
}

/** Ajuda (sem tela de referência): os contatos da academia (E1) e as perguntas frequentes. */
@Component({
  selector: 'app-ajuda-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, Icon, Tela],
  styles: `
    h2 {
      margin: 0 0 8px;
      font-size: 16px;
      line-height: 24px;
    }
    .contatos {
      padding: 16px 16px 4px;
    }
    .contatos h2 {
      margin-bottom: 4px;
    }
    .contato {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 56px;
      padding: 10px 0;
      color: var(--ink);
      text-decoration: none;
    }
    .contato__icone {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      border-radius: var(--radius-control);
      background: var(--accent-soft);
      color: var(--accent-text);
    }
    .contato__texto {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
    }
    .contato__rotulo {
      font-size: 16px;
      line-height: 20px;
      font-weight: var(--font-weight-semibold);
    }
    .contato__valor {
      margin-top: 2px;
      font-size: 14px;
      line-height: 20px;
      color: var(--muted);
      overflow-wrap: anywhere;
      white-space: pre-line;
    }
    .contato__seta {
      flex: none;
      color: var(--muted);
      font-size: 20px;
    }
    a.contato:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
      border-radius: var(--radius-control);
    }
  `,
  template: `
    <app-tela titulo="Ajuda" voltar="/mais" [ajuda]="false">
      @if (contatos().length) {
        <section class="cartao contatos" aria-labelledby="fale-com-a-academia">
          <h2 id="fale-com-a-academia">Fale com a {{ nomeDaAcademia() }}</h2>
          <ul class="itens">
            @for (contato of contatos(); track contato.rotulo) {
              <li>
                @if (contato.link) {
                  <a
                    class="contato"
                    [href]="contato.link"
                    [attr.target]="contato.fora ? '_blank' : null"
                    [attr.rel]="contato.fora ? 'noopener' : null"
                  >
                    <ng-container
                      *ngTemplateOutlet="conteudo; context: { $implicit: contato }"
                    ></ng-container>
                    <span class="contato__seta" aria-hidden="true">›</span>
                  </a>
                } @else {
                  <div class="contato">
                    <ng-container
                      *ngTemplateOutlet="conteudo; context: { $implicit: contato }"
                    ></ng-container>
                  </div>
                }
              </li>
            }
          </ul>
        </section>
      } @else if (recurso.estado() !== 'carregando') {
        <section class="cartao">
          <h2>Fale com a academia</h2>
          <p class="recado apagado">
            Para o que o app não resolve, procure a recepção da {{ nomeDaAcademia() }}.
          </p>
        </section>
      }
      @for (item of perguntas; track item.pergunta) {
        <section class="cartao">
          <h2>{{ item.pergunta }}</h2>
          <p class="recado apagado">{{ item.resposta }}</p>
        </section>
      }
    </app-tela>

    <ng-template #conteudo let-contato>
      <span class="contato__icone" aria-hidden="true">
        <ui-icon [name]="contato.icone" [size]="20" />
      </span>
      <span class="contato__texto">
        <span class="contato__rotulo">{{ contato.rotulo }}</span>
        <span class="contato__valor">{{ contato.valor }}</span>
      </span>
    </ng-template>
  `,
})
export class AjudaPage implements OnInit {
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly tenant = inject(TenantStore);
  protected readonly perguntas = PERGUNTAS;

  protected readonly recurso = criarRecurso(() => this.api.get('/api/app/academia/contatos'));
  protected readonly contatos = computed(() => {
    const dados = this.recurso.dados();
    return dados ? listaDeContatos(dados) : [];
  });
  protected readonly nomeDaAcademia = computed(
    () => this.tenant.identidade()?.nome ?? 'sua academia',
  );

  ngOnInit(): void {
    void this.recurso.carregar();
  }
}

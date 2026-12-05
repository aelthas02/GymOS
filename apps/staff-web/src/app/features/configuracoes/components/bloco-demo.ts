import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import { DataBrPipe } from '@gymos/shared-pipes';
import { Badge, Button, Field, FieldControl, ToastService } from '@gymos/ui';
import { DemoStore, type LinkDeDemo } from '../data-access/demo.store';
import { CartaoDoBloco } from './cartao-do-bloco';
import { ESTILOS_DOS_CAMPOS } from './estilos';

const SITUACOES = {
  valido: { texto: 'Válido', variante: 'ok' },
  expirado: { texto: 'Expirado', variante: 'off' },
  revogado: { texto: 'Revogado', variante: 'late' },
} as const;

/** "Gerar link de demonstração do app do aluno" (D5): só nas academias que vendem o GymOS. */
@Component({
  selector: 'app-bloco-demo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DemoStore],
  imports: [Badge, Button, CartaoDoBloco, DataBrPipe, Field, FieldControl],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      :host {
        display: flex;
        flex-direction: column;
      }
      .demo {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .validade {
        max-width: 220px;
      }
      .gerado {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .gerado input {
        flex: 1 1 220px;
        width: auto;
        min-width: 0;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        padding: 10px 0;
        border-top: 1px solid var(--divider);
        font-size: 13px;
      }
      li > div {
        flex: 1 1 220px;
        min-width: 0;
        overflow-wrap: anywhere;
      }
    `,
  ],
  template: `
    @if (store.estado() !== 'indisponivel' && store.estado() !== 'carregando') {
      <app-cartao-do-bloco
        titulo="Gerar link de demonstração do app do aluno"
        subtitulo="Mande ao cliente: abre o app já logado como um aluno fictício"
        rotuloDoBotao="Gerar link"
        [podeEditar]="podeEditar"
        [estado]="store.estado() === 'erro' ? 'erro' : 'pronto'"
        [salvando]="store.gerando()"
        [erroAoSalvar]="store.erro()"
        (salvar)="store.gerar(horas())"
        (tentarDeNovo)="store.carregar()"
      >
        <div class="demo">
          @if (podeEditar) {
            <ui-field class="validade" label="Validade">
              <select uiFieldControl class="campo" (change)="escolher($event)">
                <option value="24">24 horas</option>
                <option value="48">48 horas</option>
                <option value="72">3 dias</option>
                <option value="168">7 dias</option>
              </select>
            </ui-field>
          }
          @if (store.gerado(); as url) {
            <div class="gerado">
              <input #campo class="campo" readonly aria-label="Link gerado" [value]="url" />
              <ui-button variant="outline" (click)="copiar(campo)">Copiar link</ui-button>
            </div>
            <p class="texto">Copie agora: por segurança, o link não aparece de novo.</p>
          }
          @if (store.links().length) {
            <ul aria-label="Links gerados">
              @for (link of store.links(); track link.id) {
                <li>
                  <div>
                    <strong>Link {{ link.id.slice(0, 8) }}</strong>
                    · vale até {{ link.expiraEm | dateBr: 'dataHora' }} · {{ link.usos }}
                    {{ link.usos === 1 ? 'uso' : 'usos' }}
                    <p class="texto">Gerado por {{ link.criadoPor }}</p>
                  </div>
                  <ui-badge [variant]="situacao(link).variante">{{
                    situacao(link).texto
                  }}</ui-badge>
                  @if (podeEditar && link.situacao === 'valido') {
                    <ui-button
                      variant="outline"
                      [loading]="store.revogando() === link.id"
                      (click)="store.revogar(link.id)"
                    >
                      Revogar
                    </ui-button>
                  }
                </li>
              }
            </ul>
          } @else {
            <p class="texto">Nenhum link gerado ainda.</p>
          }
        </div>
      </app-cartao-do-bloco>
    }
  `,
})
export class BlocoDemo {
  protected readonly store = inject(DemoStore);
  private readonly toast = inject(ToastService);
  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode('configuracoes.demo:editar');
  protected readonly horas = signal(24);

  constructor() {
    this.store.carregar();
  }

  protected escolher(evento: Event): void {
    this.horas.set(Number((evento.target as HTMLSelectElement).value));
  }

  protected situacao(link: LinkDeDemo) {
    return SITUACOES[link.situacao];
  }

  /** Sem a área de transferência, o link fica selecionado para copiar à mão. */
  protected async copiar(campo: HTMLInputElement): Promise<void> {
    try {
      await navigator.clipboard.writeText(campo.value);
      this.toast.show({ message: 'Link copiado.', tone: 'success' });
    } catch {
      campo.select();
    }
  }
}

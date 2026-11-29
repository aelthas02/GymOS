import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { ColorPicker, Field, FieldControl, FileDropzone, tokens } from '@gymos/ui';
import { forkJoin, switchMap, tap } from 'rxjs';
import { TenantStore } from '../../../core/tenant/tenant.store';
import { ESTILOS_DOS_CAMPOS } from '../../configuracoes/components/estilos';
import { Recurso } from '../../configuracoes/data-access/recurso';
import { CORES_SUGERIDAS } from '../../configuracoes/utils/apresentacao';
import { MolduraDoPasso } from '../components/moldura-do-passo';
import { AssistenteStore } from '../data-access/assistente.store';
import type { Progresso } from '../models/progresso';

const PASSO = 1;
const TAMANHO_MAXIMO_DO_LOGOTIPO = 5 * 1024 * 1024;

interface Dados {
  readonly progresso: Progresso;
  readonly identidade: Schemas['IdentidadeDoTenantDto'];
}

/** Passo 1 (`Passo1.html`): nome, logotipo e cor principal; salvar aplica o tema na hora. */
@Component({
  selector: 'app-passo-identidade-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AssistenteStore],
  imports: [MolduraDoPasso, Field, FieldControl, FileDropzone, ColorPicker],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      .passo {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      :host ::ng-deep ui-file-dropzone button {
        min-height: 40px;
      }
      .logotipo {
        display: flex;
        align-items: center;
        gap: 12px;
        font-size: 13px;
        color: var(--muted);
      }
      .logotipo img {
        max-width: 160px;
        max-height: 48px;
      }
    `,
  ],
  template: `
    <app-moldura-do-passo
      [passo]="1"
      titulo="Identidade visual"
      descricao="É o que o aluno vê no app. Escolha o nome, o logotipo e a cor da academia."
      [estado]="dados.estado()"
      [ocupado]="assistente.ocupado()"
      [erro]="assistente.erro()"
      (continuar)="continuar()"
      (pular)="pular()"
      (tentarDeNovo)="dados.carregar()"
    >
      <div class="passo">
        <ui-field label="Nome da academia" [error]="erroDoNome() ?? undefined">
          <input
            uiFieldControl
            class="campo"
            maxlength="80"
            autocomplete="organization"
            enterkeyhint="done"
            [value]="nome()"
            (input)="escreverNome($event)"
          />
        </ui-field>
        <ui-file-dropzone
          title="Arraste o logotipo aqui"
          hint="PNG ou SVG, fundo transparente"
          [accept]="tiposDoLogotipo"
          [maxSize]="tamanhoMaximo"
          [disabled]="assistente.ocupado()"
          (fileSelected)="enviarLogotipo($event)"
        />
        @if (logotipo(); as endereco) {
          <div class="logotipo">
            <img [src]="endereco" alt="Logotipo da academia" />
            <span>Logotipo atual. Envie outro arquivo para trocar.</span>
          </div>
        }
        <ui-color-picker label="Cor principal" [swatches]="cores" [(value)]="cor" />
      </div>
    </app-moldura-do-passo>
  `,
})
export class PassoIdentidadePage {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly tenant = inject(TenantStore);
  protected readonly assistente = inject(AssistenteStore);

  protected readonly cores = CORES_SUGERIDAS;
  protected readonly tiposDoLogotipo = ['.png', '.svg'];
  protected readonly tamanhoMaximo = TAMANHO_MAXIMO_DO_LOGOTIPO;

  protected readonly nome = signal('');
  protected readonly cor = signal<string>(tokens.accent);
  protected readonly logotipo = signal<string | null>(null);
  protected readonly erroDoNome = signal<string | null>(null);

  protected readonly dados = new Recurso<Dados>(() =>
    forkJoin({
      progresso: this.assistente.ler(),
      identidade: this.api.get('/api/public/tenant'),
    }),
  );

  constructor() {
    effect(() => {
      const dados = this.dados.dados();
      if (dados) {
        untracked(() => {
          this.nome.set(dados.identidade.nome);
          this.cor.set(dados.identidade.corDestaque.toUpperCase());
          this.logotipo.set(dados.identidade.logotipoUrl);
        });
      }
    });
    this.dados.carregar();
  }

  protected escreverNome(evento: Event): void {
    this.nome.set((evento.target as HTMLInputElement).value);
    this.erroDoNome.set(null);
  }

  protected enviarLogotipo(arquivo: File): void {
    const corpo = new FormData();
    corpo.append('arquivo', arquivo);
    this.assistente.executar(
      // O contrato descreve o envio como multipart, que o cliente tipado não modela.
      this.api.post('/api/tenant/logotipo', corpo as never),
      'Não foi possível enviar o logotipo.',
      ({ logotipoUrl }) => this.logotipo.set(logotipoUrl),
    );
  }

  protected continuar(): void {
    const atual = this.dados.dados();
    const nome = this.nome().trim();
    if (!atual) {
      return;
    }
    if (nome === '') {
      this.erroDoNome.set('Informe o nome da academia.');
      return;
    }
    this.assistente.executar(
      this.api
        .put('/api/tenant/identidade', {
          nome,
          corDestaque: this.cor(),
          logotipoUrl: this.logotipo(),
        })
        .pipe(
          tap((salva) => this.tenant.aplicar(salva)),
          switchMap(() => this.assistente.registrar(atual.progresso, PASSO, 'concluido')),
        ),
      'Não foi possível salvar a identidade visual.',
      () => this.assistente.avancar(PASSO),
    );
  }

  protected pular(): void {
    const atual = this.dados.dados();
    if (atual) {
      this.assistente.pular(atual.progresso, PASSO);
    }
  }
}

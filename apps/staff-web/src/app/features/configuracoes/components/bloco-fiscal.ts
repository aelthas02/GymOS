import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  MascaraCnpj,
  MascaraPercentual,
  PERMISSION_CHECKER,
  Validadores,
} from '@gymos/shared-forms';
import { pontosBase } from '@gymos/shared-money';
import { Badge, Button, Field, FieldControl, ToastService } from '@gymos/ui';
import { type DadosFiscais, FiscalStore } from '../data-access/fiscal.store';
import { SITUACOES_DO_CERTIFICADO, textoDoCertificado } from '../utils/apresentacao';
import { mensagemDoCampo } from '../utils/formulario';
import { CartaoDoBloco } from './cartao-do-bloco';
import { type CertificadoEscolhido, CertificadoModal } from './certificado-modal';
import { ESTILOS_DOS_CAMPOS } from './estilos';
import { LinhaComChave } from './linha-com-chave';

const ALIQUOTA_MAXIMA_EM_PONTOS_BASE = 10_000;

/** Os mesmos limites de tamanho da API. */
const texto = (maximo: number) =>
  new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(2), Validators.maxLength(maximo)],
  });

/** "Dados fiscais e notas": dados da emissora, certificado A1 e "Quando emitir". */
@Component({
  selector: 'app-bloco-fiscal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [FiscalStore],
  imports: [
    ReactiveFormsModule,
    Badge,
    Button,
    CartaoDoBloco,
    CertificadoModal,
    Field,
    FieldControl,
    LinhaComChave,
    MascaraCnpj,
    MascaraPercentual,
  ],
  styles: [
    ESTILOS_DOS_CAMPOS,
    `
      :host {
        display: block;
      }
      .fiscal {
        display: flex;
        flex-wrap: wrap;
        gap: 24px;
        align-items: flex-start;
      }
      .fiscal__dados {
        display: flex;
        flex: 1.2 1 420px;
        flex-direction: column;
        gap: 14px;
        min-width: 0;
      }
      .fiscal__emissao {
        flex: 1 1 300px;
        min-width: 0;
      }
      .fiscal__emissao .rotulo {
        margin-bottom: 2px;
      }
      .campos > .fiscal__regime {
        flex-basis: 200px;
      }
      .campos > .fiscal__municipio {
        flex-basis: 180px;
      }
      .campos > .fiscal__inteiro {
        flex-basis: 100%;
      }
      .campos > .fiscal__codigo {
        flex-basis: 240px;
      }
      .campos > .fiscal__aliquota {
        flex-basis: 100px;
      }
      .certificado {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 14px;
        border: 1px solid var(--border);
        border-radius: 12px;
      }
      .certificado__nome {
        flex: 1;
        font-size: 14px;
      }
      .certificado__validade {
        color: var(--muted);
        font-size: 12px;
      }
      .emissor {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: 12px;
        color: var(--muted);
        font-size: 13px;
      }
      .emissor b {
        color: var(--ink);
      }
    `,
  ],
  template: `
    <app-cartao-do-bloco
      titulo="Dados fiscais e notas"
      subtitulo="Emissão automática de nota fiscal pelo sistema"
      [podeEditar]="podeEditar"
      [estado]="store.fiscais.estado()"
      [salvando]="store.fiscais.salvando()"
      [erroAoSalvar]="modalAberto() ? null : store.fiscais.erroAoSalvar()"
      (salvar)="salvar()"
      (tentarDeNovo)="store.fiscais.carregar()"
    >
      <div class="fiscal" [formGroup]="form">
        <div class="fiscal__dados">
          <div class="campos">
            <ui-field class="fiscal__inteiro" label="Razão social" [error]="erros().razaoSocial">
              <input
                uiFieldControl
                class="campo"
                formControlName="razaoSocial"
                autocomplete="organization"
                enterkeyhint="next"
              />
            </ui-field>
            <ui-field class="fiscal__inteiro" label="CNPJ" [error]="erros().cnpj">
              <input uiFieldControl class="campo" appCnpj formControlName="cnpj" />
            </ui-field>
          </div>
          <div class="campos">
            <ui-field class="fiscal__regime" label="Regime tributário" [error]="erros().regime">
              <input
                uiFieldControl
                class="campo"
                formControlName="regime"
                autocomplete="off"
                enterkeyhint="next"
              />
            </ui-field>
            <ui-field class="fiscal__municipio" label="Município" [error]="erros().municipio">
              <input
                uiFieldControl
                class="campo"
                formControlName="municipio"
                autocomplete="off"
                enterkeyhint="next"
              />
            </ui-field>
          </div>
          <div class="campos">
            <ui-field
              class="fiscal__codigo"
              label="Código do serviço (NFS-e)"
              [error]="erros().codigoDoServico"
            >
              <input
                uiFieldControl
                class="campo"
                formControlName="codigoDoServico"
                autocomplete="off"
                enterkeyhint="next"
              />
            </ui-field>
            <ui-field class="fiscal__aliquota" label="Alíquota ISS" [error]="erros().aliquota">
              <input uiFieldControl class="campo" appPercent formControlName="aliquota" />
            </ui-field>
          </div>
          <div class="certificado">
            <span class="certificado__nome">
              <b>Certificado digital A1</b>
              <div class="certificado__validade">{{ certificado().validade }}</div>
            </span>
            <ui-badge [variant]="certificado().tom">{{ certificado().rotulo }}</ui-badge>
            @if (podeEditar) {
              <ui-button variant="outline" (click)="trocarCertificado()">Trocar</ui-button>
            }
          </div>
        </div>
        <div class="fiscal__emissao">
          <div class="rotulo">Quando emitir</div>
          <app-linha-com-chave
            titulo="Mensalidades (NFS-e)"
            descricao="Ao confirmar o pagamento"
            [desabilitada]="!podeEditar"
            [(ligada)]="nfseAoConfirmar"
          />
          <app-linha-com-chave
            titulo="Vendas da Loja (NFC-e)"
            descricao="No momento da venda"
            [desabilitada]="!podeEditar"
            [(ligada)]="nfceNaVenda"
          />
          <app-linha-com-chave
            titulo="Enviar nota ao aluno"
            descricao="Por e-mail e WhatsApp"
            [desabilitada]="!podeEditar"
            [(ligada)]="enviarAoAluno"
          />
          <app-linha-com-chave
            titulo="Emitir em lote no fim do mês"
            descricao="Em vez de nota a nota"
            [desabilitada]="!podeEditar"
            [(ligada)]="emLote"
          />
          <div class="emissor">
            Emissor fiscal:<b>{{ emissorConectado() ? 'integrado' : 'não integrado' }}</b>
            <ui-badge [variant]="emissorConectado() ? 'ok' : 'off'">
              {{ emissorConectado() ? 'Conectado' : 'Desconectado' }}
            </ui-badge>
          </div>
        </div>
      </div>
    </app-cartao-do-bloco>
    <app-certificado-modal
      [(aberto)]="modalAberto"
      [enviando]="store.fiscais.salvando()"
      [erro]="store.fiscais.erroAoSalvar()"
      (enviar)="enviarCertificado($event)"
    />
  `,
})
export class BlocoFiscal {
  protected readonly store = inject(FiscalStore);
  private readonly toast = inject(ToastService);

  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode('configuracoes.fiscal:editar');

  protected readonly form = new FormGroup({
    razaoSocial: texto(160),
    cnpj: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validadores.cnpj],
    }),
    regime: texto(80),
    municipio: texto(120),
    codigoDoServico: texto(160),
    aliquota: new FormControl<number | null>(null, [
      Validators.required,
      Validators.max(ALIQUOTA_MAXIMA_EM_PONTOS_BASE),
    ]),
  });
  protected readonly nfseAoConfirmar = signal(true);
  protected readonly nfceNaVenda = signal(true);
  protected readonly enviarAoAluno = signal(true);
  protected readonly emLote = signal(false);
  protected readonly modalAberto = signal(false);

  private readonly enviado = signal(false);
  private readonly eventos = toSignal(this.form.events, { initialValue: null });

  protected readonly erros = computed(() => {
    this.eventos();
    const enviado = this.enviado();
    const c = this.form.controls;
    return {
      razaoSocial: mensagemDoCampo(c.razaoSocial, enviado),
      cnpj: mensagemDoCampo(c.cnpj, enviado),
      regime: mensagemDoCampo(c.regime, enviado),
      municipio: mensagemDoCampo(c.municipio, enviado),
      codigoDoServico: mensagemDoCampo(c.codigoDoServico, enviado),
      aliquota: mensagemDoCampo(c.aliquota, enviado),
    };
  });
  protected readonly certificado = computed(() => {
    const certificado = this.store.fiscais.dados()?.certificado ?? {
      validade: null,
      situacao: 'ausente' as const,
    };
    return {
      validade: textoDoCertificado(certificado),
      ...SITUACOES_DO_CERTIFICADO[certificado.situacao],
    };
  });
  protected readonly emissorConectado = computed(
    () => this.store.fiscais.dados()?.emissor.conectado ?? false,
  );

  constructor() {
    effect(() => {
      const dados = this.store.fiscais.dados();
      if (dados) {
        untracked(() => this.preencher(dados));
      }
    });
    this.store.fiscais.carregar();
  }

  protected salvar(): void {
    this.enviado.set(true);
    if (this.form.invalid) {
      return;
    }
    const { razaoSocial, cnpj, regime, municipio, codigoDoServico, aliquota } =
      this.form.getRawValue();
    this.store.salvar(
      {
        razaoSocial: razaoSocial.trim(),
        cnpj,
        regime: regime.trim(),
        municipio: municipio.trim(),
        codigoDoServico: codigoDoServico.trim(),
        aliquotaIssPontosBase: aliquota ?? 0,
        emitirNfseAoConfirmar: this.nfseAoConfirmar(),
        emitirNfceNaVenda: this.nfceNaVenda(),
        enviarAoAluno: this.enviarAoAluno(),
        emitirEmLote: this.emLote(),
      },
      () => {
        this.form.markAsPristine();
        this.toast.show({ message: 'Dados fiscais salvos.', tone: 'success' });
      },
    );
  }

  protected trocarCertificado(): void {
    if (!this.store.fiscais.dados()?.preenchido) {
      this.toast.show({
        message: 'Salve os dados fiscais antes de enviar o certificado.',
        tone: 'info',
      });
      return;
    }
    this.store.fiscais.erroAoSalvar.set(null);
    this.modalAberto.set(true);
  }

  protected enviarCertificado({ arquivoBase64, senha }: CertificadoEscolhido): void {
    this.store.enviarCertificado(arquivoBase64, senha, () => {
      this.modalAberto.set(false);
      this.toast.show({ message: 'Certificado enviado.', tone: 'success' });
    });
  }

  private preencher(dados: DadosFiscais): void {
    // Trocar o certificado devolve os dados salvos: não desfaz o que ainda está sendo editado.
    if (this.form.dirty) {
      return;
    }
    this.enviado.set(false);
    this.nfseAoConfirmar.set(dados.emitirNfseAoConfirmar);
    this.nfceNaVenda.set(dados.emitirNfceNaVenda);
    this.enviarAoAluno.set(dados.enviarAoAluno);
    this.emLote.set(dados.emitirEmLote);
    this.form.reset({
      razaoSocial: dados.razaoSocial,
      cnpj: dados.cnpj,
      regime: dados.regime,
      municipio: dados.municipio,
      codigoDoServico: dados.codigoDoServico,
      aliquota: dados.preenchido ? pontosBase(dados.aliquotaIssPontosBase) : null,
    });
    if (!this.podeEditar) {
      this.form.disable();
    }
  }
}

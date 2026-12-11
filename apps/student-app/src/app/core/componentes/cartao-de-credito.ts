import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type OnInit,
  output,
  signal,
} from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { KeyboardSafe } from '@gymos/shared-forms';
import { firstValueFrom } from 'rxjs';
import { reais } from '../dinheiro';
import { mensagemDaRecusa } from '../mensagem-da-api';
import { ModoDemo } from '../sessao/modo-demo';

export type CartaoSalvo = Schemas['CartaoSalvoDto'];

export interface EscolhaDoCartao {
  cartaoId: string;
  parcelas: number;
  final: string;
}

/** Cada parcela no cartão vale pelo menos R$ 10,00 (a mesma regra da API). */
const PARCELA_MINIMA_CENTAVOS = 1000;

const BANDEIRAS: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  elo: 'Elo',
  amex: 'Amex',
  hipercard: 'Hipercard',
};

export const nomeDoCartao = (cartao: Pick<CartaoSalvo, 'bandeira' | 'final'>): string =>
  `${BANDEIRAS[cartao.bandeira] ?? 'Cartão'} final ${cartao.final}`;

/** Cartão de teste da demonstração: o provedor fake aprova e nada é cobrado. */
const CARTAO_DE_TESTE = { numero: '4242 4242 4242 4242', cvv: '123', nome: 'CONTA DE TESTE' };

/** "4242424242424242" vira "4242 4242 4242 4242" enquanto o aluno digita. */
function emGrupos(texto: string): string {
  return texto
    .replace(/\D/g, '')
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** "0830" ou "08/30" vira { mes: 8, ano: 2030 }. */
function validadeDe(texto: string): { mes: number; ano: number } | null {
  const digitos = texto.replace(/\D/g, '');
  if (digitos.length !== 4) {
    return null;
  }
  const mes = Number(digitos.slice(0, 2));
  return mes >= 1 && mes <= 12 ? { mes, ano: 2000 + Number(digitos.slice(2)) } : null;
}

/**
 * Cartão de crédito no app (E5): escolhe um cartão salvo ou cadastra outro (número, validade, CVV e
 * nome vão direto para a tokenização do provedor; só o final e a bandeira voltam), as parcelas
 * quando a compra admite, e confirma. Na demo, o formulário já vem com o cartão de teste.
 */
@Component({
  selector: 'app-cartao-de-credito',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    fieldset {
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      margin-bottom: 8px;
      font-size: 14px;
      font-weight: var(--font-weight-semibold);
    }
    .opcao {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
    }
    .escolha {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 12px;
      min-width: 0;
      min-height: 52px;
      margin: 0;
      cursor: pointer;
    }
    .opcao + .opcao {
      margin-top: 8px;
    }
    .opcao:has(input:checked) {
      border-color: var(--ink);
    }
    .opcao:has(input:disabled) {
      opacity: 0.6;
    }
    .opcao:has(input:disabled) .escolha {
      cursor: default;
    }
    .opcao input {
      width: 20px;
      height: 20px;
      margin: 0;
      accent-color: var(--ink);
    }
    .nome {
      flex: 1;
      min-width: 0;
      font-size: 16px;
      font-weight: var(--font-weight-semibold);
    }
    .remover {
      min-height: 44px;
      padding: 0 4px;
      border: 0;
      background: none;
      color: var(--ink);
      font: var(--font-weight-semibold) 14px var(--font);
      text-decoration: underline;
      cursor: pointer;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    label {
      margin-bottom: -6px;
      font-size: 14px;
      font-weight: var(--font-weight-semibold);
    }
    .lado-a-lado {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .lado-a-lado > div {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
    }
    .marcar {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 44px;
      margin: 0;
      font-weight: var(--font-weight-regular);
    }
    .marcar input {
      width: 20px;
      height: 20px;
      margin: 0;
      accent-color: var(--ink);
    }
  `,
  template: `
    @if (demo()) {
      <p class="recado apagado">
        Demonstração: use o cartão de teste já preenchido. Nada é cobrado de verdade.
      </p>
    }

    @if (carregando()) {
      <p class="recado apagado" role="status">Carregando cartões…</p>
    } @else {
      @if (cartoes().length > 0 && !cadastrando()) {
        <fieldset>
          <legend>Cartões salvos</legend>
          @for (cartao of cartoes(); track cartao.id) {
            <div class="opcao">
              <label class="escolha">
                <input
                  type="radio"
                  name="cartao"
                  [value]="cartao.id"
                  [checked]="cartao.id === escolhido()"
                  [disabled]="cartao.vencido"
                  (change)="escolhido.set(cartao.id)"
                />
                <span class="nome">
                  {{ nomeDoCartao(cartao) }}
                  <span class="apagado">
                    {{ cartao.vencido ? 'vencido' : cartao.validade }}
                    {{ cartao.preferido ? '· forma atual' : '' }}
                  </span>
                </span>
              </label>
              @if (gerenciar() && !cartao.preferido) {
                <button
                  type="button"
                  class="remover"
                  [attr.aria-label]="'Remover ' + nomeDoCartao(cartao)"
                  [disabled]="ocupado()"
                  (click)="remover(cartao)"
                >
                  Remover
                </button>
              }
            </div>
          }
        </fieldset>
        <button type="button" class="botao" (click)="abrirCadastro()">
          Adicionar outro cartão
        </button>
      }

      @if (cadastrando() || cartoes().length === 0) {
        <form appKeyboardSafe novalidate aria-label="Novo cartão" (submit)="cadastrar($event)">
          <label for="cartao-numero">Número do cartão</label>
          <input
            id="cartao-numero"
            class="campo"
            inputmode="numeric"
            autocomplete="cc-number"
            maxlength="23"
            required
            [value]="numero()"
            (input)="
              numero.set(emGrupos($any($event.target).value)); $any($event.target).value = numero()
            "
          />
          <div class="lado-a-lado">
            <div>
              <label for="cartao-validade">Validade</label>
              <input
                id="cartao-validade"
                class="campo"
                inputmode="numeric"
                autocomplete="cc-exp"
                placeholder="MM/AA"
                maxlength="5"
                required
                [value]="validade()"
                (input)="validade.set($any($event.target).value)"
              />
            </div>
            <div>
              <label for="cartao-cvv">CVV</label>
              <input
                id="cartao-cvv"
                class="campo"
                inputmode="numeric"
                autocomplete="cc-csc"
                maxlength="4"
                required
                [value]="cvv()"
                (input)="cvv.set($any($event.target).value)"
              />
            </div>
          </div>
          <label for="cartao-nome">Nome impresso no cartão</label>
          <input
            id="cartao-nome"
            class="campo"
            autocomplete="cc-name"
            autocapitalize="characters"
            maxlength="60"
            required
            [value]="nome()"
            (input)="nome.set($any($event.target).value)"
          />
          @if (podeSerForma()) {
            <label class="marcar">
              <input
                type="checkbox"
                [checked]="usarComoForma()"
                (change)="usarComoForma.set($any($event.target).checked)"
              />
              Usar como forma de pagamento do plano
            </label>
          }
          <p class="recado apagado">
            Os dados vão direto para o provedor de pagamento. A academia guarda só o final e a
            bandeira.
          </p>
          <button type="submit" class="botao botao--escuro" [disabled]="ocupado()">
            Salvar cartão
          </button>
          @if (cartoes().length > 0) {
            <button type="button" class="botao" (click)="cadastrando.set(false)">Voltar</button>
          }
        </form>
      }

      @if (!cadastrando() && cartoes().length > 0) {
        @if (opcoesDeParcelas().length > 1) {
          <label for="cartao-parcelas">Parcelas</label>
          <select
            id="cartao-parcelas"
            class="campo"
            [value]="parcelas()"
            (change)="parcelas.set(+$any($event.target).value)"
          >
            @for (opcao of opcoesDeParcelas(); track opcao.vezes) {
              <option [value]="opcao.vezes">{{ opcao.texto }}</option>
            }
          </select>
        }
        <button
          type="button"
          class="botao botao--acento botao--largo botao--grande"
          [disabled]="!escolhido() || ocupado() || pausado()"
          (click)="confirmarEscolha()"
        >
          {{ acao() }}
        </button>
      }
    }

    @if (erro(); as texto) {
      <p class="recado recado--erro" role="alert">{{ texto }}</p>
    }
  `,
})
export class CartaoDeCredito implements OnInit {
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly demo = inject(ModoDemo).ativo;
  protected readonly nomeDoCartao = nomeDoCartao;
  protected readonly emGrupos = emGrupos;

  /** Texto do botão final, ex.: "Pagar R$ 119,00". */
  readonly acao = input.required<string>();
  /** Valor da compra, para as parcelas; sem valor, não há parcelas (troca da forma). */
  readonly valorCentavos = input<number>(0);
  readonly parcelasMax = input<number>(1);
  /** Mostra "Remover" nos cartões que não são a forma atual. */
  readonly gerenciar = input<boolean>(false);
  /** Oferece "Usar como forma de pagamento" no cadastro. */
  readonly podeSerForma = input<boolean>(false);
  /** A tela que recebeu a escolha ainda está trabalhando (pagando ou trocando). */
  readonly pausado = input<boolean>(false);

  readonly confirmar = output<EscolhaDoCartao>();
  /** Um cartão foi salvo como forma de pagamento: a tela recarrega. */
  readonly formaTrocada = output<void>();

  protected readonly cartoes = signal<CartaoSalvo[]>([]);
  protected readonly carregando = signal(true);
  protected readonly ocupado = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly escolhido = signal<string | null>(null);
  protected readonly cadastrando = signal(false);
  protected readonly parcelas = signal(1);

  protected readonly numero = signal('');
  protected readonly validade = signal('');
  protected readonly cvv = signal('');
  protected readonly nome = signal('');
  protected readonly usarComoForma = signal(false);

  protected readonly opcoesDeParcelas = computed(() => {
    const valor = this.valorCentavos();
    const maximo = Math.max(
      1,
      Math.min(this.parcelasMax(), Math.floor(valor / PARCELA_MINIMA_CENTAVOS)),
    );
    return Array.from({ length: maximo }, (_, i) => {
      const vezes = i + 1;
      return {
        vezes,
        texto:
          vezes === 1
            ? `À vista, ${reais(valor)}`
            : `${vezes}x de ${reais(Math.ceil(valor / vezes))} sem juros`,
      };
    });
  });

  async ngOnInit(): Promise<void> {
    if (this.demo()) {
      const ano = String((new Date().getFullYear() + 3) % 100).padStart(2, '0');
      this.numero.set(CARTAO_DE_TESTE.numero);
      this.validade.set(`12/${ano}`);
      this.cvv.set(CARTAO_DE_TESTE.cvv);
      this.nome.set(CARTAO_DE_TESTE.nome);
    }
    await this.carregar();
  }

  protected abrirCadastro(): void {
    this.erro.set(null);
    this.cadastrando.set(true);
  }

  protected async cadastrar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.ocupado()) {
      return;
    }
    const validade = validadeDe(this.validade());
    const numero = this.numero().replace(/\D/g, '');
    const cvv = this.cvv().trim();
    const nome = this.nome().trim();
    if (numero.length < 13 || !validade || !/^\d{3,4}$/.test(cvv) || nome.length < 2) {
      this.erro.set('Confira o número, a validade (MM/AA), o CVV e o nome.');
      return;
    }
    const usarComoForma = this.podeSerForma() && this.usarComoForma();
    await this.executar(async () => {
      const cartao = await firstValueFrom(
        this.api.post('/api/app/cobranca/cartoes', {
          numero,
          validadeMes: validade.mes,
          validadeAno: validade.ano,
          cvv,
          nome,
          usarComoForma,
        }),
      );
      // Nada do cartão fica na tela depois de salvo.
      this.cvv.set('');
      if (!this.demo()) {
        this.numero.set('');
        this.validade.set('');
        this.nome.set('');
      }
      this.cadastrando.set(false);
      await this.carregar(cartao.id);
      if (usarComoForma) {
        this.formaTrocada.emit();
      }
    });
  }

  protected remover(cartao: CartaoSalvo): Promise<void> {
    return this.executar(async () => {
      await firstValueFrom(
        this.api.delete('/api/app/cobranca/cartoes/{id}', { caminho: { id: cartao.id } }),
      );
      await this.carregar();
    });
  }

  protected confirmarEscolha(): void {
    const cartao = this.cartoes().find((item) => item.id === this.escolhido());
    if (cartao && !cartao.vencido) {
      this.confirmar.emit({ cartaoId: cartao.id, parcelas: this.parcelas(), final: cartao.final });
    }
  }

  private async carregar(escolher?: string): Promise<void> {
    try {
      const cartoes = await firstValueFrom(this.api.get('/api/app/cobranca/cartoes'));
      this.cartoes.set(cartoes);
      const validos = cartoes.filter((cartao) => !cartao.vencido);
      const atual = validos.find((cartao) => cartao.id === (escolher ?? this.escolhido()));
      this.escolhido.set(
        (atual ?? validos.find((cartao) => cartao.preferido) ?? validos[0])?.id ?? null,
      );
    } catch (erro) {
      this.erro.set(mensagemDaRecusa(erro));
    } finally {
      this.carregando.set(false);
    }
  }

  private async executar(acao: () => Promise<void>): Promise<void> {
    this.ocupado.set(true);
    this.erro.set(null);
    try {
      await acao();
    } catch (erro) {
      this.erro.set(mensagemDaRecusa(erro));
    } finally {
      this.ocupado.set(false);
    }
  }
}

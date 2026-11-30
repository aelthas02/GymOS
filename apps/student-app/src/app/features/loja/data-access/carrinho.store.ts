import { computed, inject, Injectable, linkedSignal, signal } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { firstValueFrom } from 'rxjs';
import { mensagemDaRecusa } from '../../../core/mensagem-da-api';
import { AuthStore } from '../../../core/sessao/auth.store';

export type ItemDoCarrinho = Schemas['ItemDoCarrinhoDto'];

/**
 * O carrinho guarda só produto e quantidade. Preço, desconto, total e estoque vêm sempre da cotação
 * do servidor (T29), refeita a cada mudança.
 */
@Injectable({ providedIn: 'root' })
export class CarrinhoStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly alunoId = inject(AuthStore).alunoId;

  /** Zera quando o aluno do aparelho muda. */
  private readonly lista = linkedSignal<string | null, ItemDoCarrinho[]>({
    source: this.alunoId,
    computation: () => [],
  });
  private readonly ultimaCotacao = linkedSignal<string | null, Schemas['CotacaoDto'] | null>({
    source: this.alunoId,
    computation: () => null,
  });
  private pedidoDeCotacao = 0;

  readonly itens = this.lista.asReadonly();
  readonly cotacao = this.ultimaCotacao.asReadonly();
  readonly cotando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly quantidade = computed(() =>
    this.itens().reduce((total, item) => total + item.quantidade, 0),
  );

  adicionar(produtoId: string): void {
    const atual = this.itens().find((item) => item.produtoId === produtoId);
    this.mudar(produtoId, (atual?.quantidade ?? 0) + 1);
  }

  /** Quantidade zero tira o produto. */
  mudar(produtoId: string, quantidade: number): void {
    this.lista.update((itens) => {
      if (quantidade <= 0) {
        return itens.filter((item) => item.produtoId !== produtoId);
      }
      return itens.some((item) => item.produtoId === produtoId)
        ? itens.map((item) => (item.produtoId === produtoId ? { produtoId, quantidade } : item))
        : [...itens, { produtoId, quantidade }];
    });
    void this.cotar();
  }

  limpar(): void {
    this.lista.set([]);
    void this.cotar();
  }

  /** Só a resposta do pedido mais recente vale. */
  async cotar(): Promise<void> {
    const pedido = ++this.pedidoDeCotacao;
    const itens = this.itens();
    this.erro.set(null);
    this.ultimaCotacao.set(null);
    this.cotando.set(itens.length > 0);
    if (itens.length === 0) {
      return;
    }
    try {
      const cotacao = await firstValueFrom(this.api.post('/api/loja/carrinho/cotacao', { itens }));
      if (pedido === this.pedidoDeCotacao) {
        this.ultimaCotacao.set(cotacao);
      }
    } catch (erro) {
      if (pedido === this.pedidoDeCotacao) {
        this.erro.set(mensagemDaRecusa(erro));
      }
    } finally {
      if (pedido === this.pedidoDeCotacao) {
        this.cotando.set(false);
      }
    }
  }
}

import { Injectable } from '@nestjs/common';
import { centavos, formatarBrl } from '@gymos/shared-money';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { Armazenamento } from '../../integracoes/application/armazenamento';
import { Relogio } from '../../platform/domain/relogio';
import {
  type Categoria,
  COR_PADRAO_DA_CATEGORIA,
  CORES_SUGERIDAS_DE_CATEGORIA,
  type DadosDaCategoria,
  type DadosDoProduto,
  DadosDaLojaInvalidosError,
  type Produto,
  reposicionar,
  type SituacaoDoProduto,
  situacaoDoProduto,
  validarCategoria,
  validarCoresPersonalizadas,
  validarEstoque,
  validarProduto,
} from '../domain/catalogo';
import { type ConfiguracaoDaLoja, validarConfiguracaoDaLoja } from '../domain/configuracao';
import { AvisosDaLoja } from './avisos';
import { CategoriaComProdutosError, ConflitoError, NaoEncontradoError } from './erros';
import {
  type FiltroDeProdutos,
  RepositorioDeCategorias,
  RepositorioDeConfiguracaoDaLoja,
  RepositorioDeMovimentos,
  RepositorioDeProdutos,
} from './portas';

export interface NovoProdutoDoPainel extends Omit<DadosDoProduto, 'estoqueMinimo'> {
  estoque: number;
  /** Sem valor, o padrão da loja. */
  estoqueMinimo?: number;
}

export interface EdicaoDoProduto extends DadosDoProduto {
  estoque: number;
  /** O estoque que a tela mostrava: o ajuste só vale se ninguém o mudou desde então. */
  estoqueAnterior: number;
}

export interface ProdutoDoPainel extends Produto {
  categoriaNome: string;
  cor: Categoria['cor'];
  situacao: SituacaoDoProduto;
  fotoUrl: string | null;
}

export interface CoresDasCategorias {
  /** As cinco cores de antes, em hex. */
  sugeridas: string[];
  /** As que a academia adicionou. */
  personalizadas: string[];
}

export interface CategoriaDoPainel extends Categoria {
  produtos: number;
}

const FOTO = /\/loja\/[^/]+\.(jpe?g|png|webp)$/i;
const VALIDADE_DA_FOTO_EM_SEGUNDOS = 3600;

/** Categorias, produtos e regras da Loja, pelo painel (T29). */
@Injectable()
export class CatalogoDaLoja {
  constructor(
    private readonly categorias: RepositorioDeCategorias,
    private readonly produtos: RepositorioDeProdutos,
    private readonly movimentos: RepositorioDeMovimentos,
    private readonly configuracoes: RepositorioDeConfiguracaoDaLoja,
    private readonly avisos: AvisosDaLoja,
    private readonly armazenamento: Armazenamento,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  // ---------- Categorias ----------

  async listarCategorias(): Promise<CategoriaDoPainel[]> {
    const porCategoria = await this.produtos.contarPorCategoria();
    return (await this.categorias.listar()).map((categoria) => ({
      ...categoria,
      produtos: porCategoria.get(categoria.id) ?? 0,
    }));
  }

  async criarCategoria(executor: Executor, dados: DadosDaCategoria): Promise<Categoria> {
    const validos = validarCategoria(dados);
    await this.conferirNomeDaCategoria(validos.nome);
    const criada = await this.categorias.criar(validos);
    await this.ordenar(criada.id, validos.posicao);
    await this.atividade.registrar(executor, {
      acao: 'cadastrou-categoria-da-loja',
      detalhe: validos.nome,
    });
    return this.categoria(criada.id);
  }

  async editarCategoria(
    executor: Executor,
    id: string,
    dados: DadosDaCategoria,
  ): Promise<Categoria> {
    await this.categoria(id);
    const validos = validarCategoria(dados);
    await this.conferirNomeDaCategoria(validos.nome, id);
    await this.categorias.atualizar(id, validos);
    await this.ordenar(id, validos.posicao);
    await this.atividade.registrar(executor, {
      acao: 'editou-categoria-da-loja',
      detalhe: validos.nome,
    });
    return this.categoria(id);
  }

  /** Com produtos, `destinoId` diz para onde eles vão. */
  async excluirCategoria(executor: Executor, id: string, destinoId?: string): Promise<void> {
    const categoria = await this.categoria(id);
    const quantos = (await this.produtos.contarPorCategoria()).get(id) ?? 0;
    let destino: Categoria | null = null;
    if (quantos > 0) {
      if (!destinoId) {
        throw new CategoriaComProdutosError(quantos);
      }
      if (destinoId === id) {
        throw new DadosDaLojaInvalidosError('Escolha outra categoria para os produtos.');
      }
      destino = await this.categoria(destinoId);
      await this.produtos.moverDeCategoria(id, destino.id);
    }
    await this.categorias.excluir(id);
    const restantes = await this.categorias.listar();
    await this.categorias.definirPosicoes(
      restantes.map((outra, indice) => ({ id: outra.id, posicao: indice + 1 })),
    );
    await this.atividade.registrar(executor, {
      acao: 'excluiu-categoria-da-loja',
      detalhe: destino
        ? `${categoria.nome}: ${quantos} produtos para ${destino.nome}`
        : categoria.nome,
    });
  }

  private async categoria(id: string): Promise<Categoria> {
    const categoria = await this.categorias.porId(id);
    if (!categoria) {
      throw new NaoEncontradoError('Categoria');
    }
    return categoria;
  }

  private async conferirNomeDaCategoria(nome: string, id?: string): Promise<void> {
    const outra = await this.categorias.porNome(nome);
    if (outra && outra.id !== id) {
      throw new ConflitoError('Já existe uma categoria com esse nome.');
    }
  }

  private async ordenar(id: string, posicao: number): Promise<void> {
    const ids = (await this.categorias.listar()).map((categoria) => categoria.id);
    await this.categorias.definirPosicoes(reposicionar(ids, id, posicao));
  }

  // ---------- Produtos ----------

  async listarProdutos(
    filtro: FiltroDeProdutos,
    paginacao: { limite: number; cursor?: string },
  ): Promise<{ itens: ProdutoDoPainel[]; proximoCursor: string | null; total: number }> {
    const pagina = await this.produtos.listar(filtro, paginacao);
    return {
      itens: await this.apresentar(pagina.itens),
      proximoCursor: pagina.proximoCursor,
      total: await this.produtos.contar(),
    };
  }

  async obterProduto(id: string): Promise<ProdutoDoPainel> {
    const [produto] = await this.apresentar([await this.produto(id)]);
    return produto as ProdutoDoPainel;
  }

  async criarProduto(executor: Executor, pedido: NovoProdutoDoPainel): Promise<ProdutoDoPainel> {
    const config = await this.configuracoes.obter();
    const { estoque, estoqueMinimo, ...resto } = pedido;
    const dados = validarProduto({
      ...resto,
      estoqueMinimo: estoqueMinimo ?? config.estoqueMinimoPadrao,
    });
    validarEstoque(estoque);
    await this.conferirProduto(dados);
    const criado = await this.produtos.criar({ ...dados, estoque, criadoEm: this.relogio.agora() });
    if (estoque > 0) {
      await this.movimentos.registrar({
        produtoId: criado.id,
        tipo: 'entrada_inicial',
        quantidade: estoque,
        estoqueDepois: estoque,
        pedidoId: null,
        usuarioId: executor.usuarioId,
        ocorridoEm: this.relogio.agora(),
      });
    }
    await this.atividade.registrar(executor, {
      acao: 'cadastrou-produto',
      detalhe: `${dados.nome}: ${formatarBrl(centavos(dados.precoCentavos))}`,
    });
    return this.obterProduto(criado.id);
  }

  async editarProduto(
    executor: Executor,
    id: string,
    edicao: EdicaoDoProduto,
  ): Promise<ProdutoDoPainel> {
    const atual = await this.produto(id);
    const { estoque, estoqueAnterior, ...resto } = edicao;
    const dados = validarProduto(resto);
    validarEstoque(estoque);
    await this.conferirProduto(dados, id);
    const salvo = await this.produtos.atualizar(id, dados);
    if (estoque !== estoqueAnterior) {
      if (!(await this.produtos.ajustarEstoque(id, estoqueAnterior, estoque))) {
        throw new ConflitoError(
          'O estoque mudou enquanto você editava. Confira o valor e salve de novo.',
        );
      }
      await this.movimentos.registrar({
        produtoId: id,
        tipo: 'ajuste',
        quantidade: estoque - estoqueAnterior,
        estoqueDepois: estoque,
        pedidoId: null,
        usuarioId: executor.usuarioId,
        ocorridoEm: this.relogio.agora(),
      });
      await this.avisos.estoqueMudou(
        salvo,
        estoqueAnterior,
        estoque,
        await this.configuracoes.obter(),
      );
    }
    const mudancas = [
      atual.precoCentavos !== dados.precoCentavos
        ? `preço ${formatarBrl(centavos(atual.precoCentavos))} → ${formatarBrl(centavos(dados.precoCentavos))}`
        : '',
      estoque !== estoqueAnterior ? `estoque ${estoqueAnterior} → ${estoque}` : '',
    ].filter(Boolean);
    await this.atividade.registrar(executor, {
      acao: 'editou-produto',
      detalhe: [dados.nome, ...mudancas].join(', '),
    });
    return this.obterProduto(id);
  }

  fotoUrl(chave: string | null): Promise<string | null> {
    return chave
      ? this.armazenamento.urlAssinada(chave, VALIDADE_DA_FOTO_EM_SEGUNDOS).then(({ url }) => url)
      : Promise.resolve(null);
  }

  private async produto(id: string): Promise<Produto> {
    const produto = await this.produtos.porId(id);
    if (!produto) {
      throw new NaoEncontradoError('Produto');
    }
    return produto;
  }

  private async conferirProduto(dados: DadosDoProduto, id?: string): Promise<void> {
    await this.categoria(dados.categoriaId);
    const mesmoSku = await this.produtos.porSku(dados.sku);
    if (mesmoSku && mesmoSku.id !== id) {
      throw new ConflitoError(`O código ${dados.sku} já é de outro produto.`);
    }
    if (dados.fotoChave) {
      if (!FOTO.test(dados.fotoChave)) {
        throw new DadosDaLojaInvalidosError('A foto precisa ser uma imagem enviada para a loja.');
      }
      // Recusa a chave de outra academia.
      await this.armazenamento.urlAssinada(dados.fotoChave);
    }
  }

  private async apresentar(produtos: readonly Produto[]): Promise<ProdutoDoPainel[]> {
    const categorias = new Map((await this.categorias.listar()).map((c) => [c.id, c]));
    return Promise.all(
      produtos.map(async (produto) => ({
        ...produto,
        categoriaNome: categorias.get(produto.categoriaId)?.nome ?? '',
        cor: categorias.get(produto.categoriaId)?.cor ?? COR_PADRAO_DA_CATEGORIA,
        situacao: situacaoDoProduto(produto),
        fotoUrl: await this.fotoUrl(produto.fotoChave),
      })),
    );
  }

  // ---------- Cores das categorias ----------

  async coresDasCategorias(): Promise<CoresDasCategorias> {
    return {
      sugeridas: Object.values(CORES_SUGERIDAS_DE_CATEGORIA),
      personalizadas: await this.configuracoes.coresPersonalizadas(),
    };
  }

  async salvarCoresDasCategorias(
    executor: Executor,
    cores: readonly string[],
  ): Promise<CoresDasCategorias> {
    const validas = validarCoresPersonalizadas(cores);
    await this.configuracoes.salvarCoresPersonalizadas(validas);
    await this.atividade.registrar(executor, {
      acao: 'alterou-cores-das-categorias',
      detalhe: `${validas.length} cores personalizadas`,
    });
    return this.coresDasCategorias();
  }

  // ---------- Regras ----------

  configuracao(): Promise<ConfiguracaoDaLoja> {
    return this.configuracoes.obter();
  }

  async salvarConfiguracao(
    executor: Executor,
    config: ConfiguracaoDaLoja,
  ): Promise<ConfiguracaoDaLoja> {
    const valida = validarConfiguracaoDaLoja(config);
    await this.configuracoes.salvar(valida);
    await this.atividade.registrar(executor, {
      acao: 'alterou-regras-da-loja',
      detalhe: `Desconto do plano anual: ${valida.descontoPlanoAnualPontosBase} pontos-base; prazo de retirada: ${valida.prazoDeRetiradaDias} dias`,
    });
    return valida;
  }
}

import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { idDaLoja, respostasDaSessao } from './sessao.fixture';

const produto = (
  n: number,
  nome: string,
  categoriaNome: string,
  cor: Schemas['ProdutoDto']['cor'],
  precoCentavos: number,
  estoque: number,
  situacao: Schemas['ProdutoDto']['situacao'],
): Schemas['ProdutoDto'] => ({
  id: idDaLoja(n),
  nome,
  categoriaId: idDaLoja(100 + n),
  categoriaNome,
  cor,
  sku: `SKU-${n}`,
  precoCentavos,
  custoCentavos: 8200,
  estoque,
  reservado: 0,
  estoqueMinimo: 5,
  descricao: '',
  fotoChave: null,
  fotoUrl: null,
  apareceNoApp: true,
  avisarEstoqueBaixo: true,
  ativo: situacao !== 'inativo',
  situacao,
});

/** A tabela de `LojaProdutos.html`. */
const pagina: Schemas['PaginaDeProdutosDto'] = {
  total: 48,
  proximoCursor: null,
  itens: [
    produto(1, 'Whey protein 900 g', 'Suplementos', 'verde', 12900, 24, 'ativo'),
    produto(2, 'Creatina 300 g', 'Suplementos', 'azul', 8900, 18, 'ativo'),
    produto(3, 'Camiseta dry', 'Vestuário', 'laranja', 5900, 6, 'estoque_baixo'),
    produto(4, 'Coqueteleira', 'Acessórios', 'roxo', 2500, 32, 'ativo'),
    produto(5, 'Barra de proteína', 'Bebidas e snacks', 'amarelo', 900, 0, 'sem_estoque'),
    produto(6, 'Luva de treino', 'Acessórios', 'roxo', 4900, 11, 'inativo'),
  ],
};

const categoria = (
  n: number,
  nome: string,
  cor: Schemas['CategoriaComContagemDto']['cor'],
  produtos: number,
): Schemas['CategoriaComContagemDto'] => ({
  id: idDaLoja(200 + n),
  nome,
  cor,
  posicao: n,
  ativa: true,
  produtos,
});

/** As três categorias dos filtros desta tela. */
const categorias = [
  categoria(1, 'Suplementos', 'verde', 18),
  categoria(2, 'Vestuário', 'laranja', 9),
  categoria(3, 'Acessórios', 'roxo', 12),
];

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaSessao,
    { caminho: '/loja/produtos?limite=50', corpo: pagina },
    { caminho: '/loja/categorias', corpo: categorias },
  ],
};

export default fixture;

import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from '../../../core/testing/sessao.fixture';

function categoria(
  numero: number,
  nome: string,
  cor: Schemas['CategoriaDaVitrineDto']['cor'],
  produto: string,
  precoCentavos: number,
): Schemas['CategoriaDaVitrineDto'] {
  const id = `7b2c3d4e-0000-4000-8000-00000000000${numero}`;
  return {
    id,
    nome,
    cor,
    produtos: [
      {
        id: `8b2c3d4e-0000-4000-8000-00000000000${numero}`,
        categoriaId: id,
        nome: produto,
        descricao: '',
        precoCentavos,
        precoComDescontoCentavos: precoCentavos,
        disponivel: true,
        fotoUrl: null,
      },
    ],
  };
}

const vitrine: Schemas['VitrineDto'] = {
  desconto: null,
  formas: {
    pix: true,
    cartao: false,
    cartaoParcelasMax: 1,
    pagarNoBalcao: true,
    retiradaNoBalcao: true,
    entregaNaAcademia: false,
    prazoDeRetiradaDias: 7,
  },
  categorias: [
    categoria(1, 'Suplementos', 'verde', 'Whey protein 900 g', 12900),
    categoria(2, 'Roupas', 'azul', 'Creatina 300 g', 8900),
    categoria(3, 'Acessórios', 'laranja', 'Camiseta dry', 5900),
    categoria(4, 'Bebidas', 'roxo', 'Coqueteleira', 2500),
  ],
};

/** Fixture de `/loja` (`AlunoLoja.html`). A barra do carrinho aparece depois do primeiro "+". */
export default {
  respostas: [
    ...respostasDaSessao(),
    { caminho: '/app/loja/vitrine', corpo: vitrine },
    { caminho: '/app/loja/pedidos', corpo: [] },
    {
      caminho: '/loja/carrinho/cotacao',
      metodo: 'POST',
      corpo: {
        itens: [],
        desconto: null,
        subtotalCentavos: 12900,
        descontoCentavos: 0,
        totalCentavos: 12900,
        formas: vitrine.formas,
        podeFinalizar: true,
      } satisfies Schemas['CotacaoDto'],
    },
  ],
} satisfies FixtureDeTela;

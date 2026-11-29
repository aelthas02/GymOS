import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { idDaLoja, respostasDaSessao } from './sessao.fixture';

const categoria = (
  n: number,
  nome: string,
  cor: Schemas['CategoriaComContagemDto']['cor'],
  produtos: number,
  ativa = true,
): Schemas['CategoriaComContagemDto'] => ({
  id: idDaLoja(200 + n),
  nome,
  cor,
  posicao: n,
  ativa,
  produtos,
});

/** A tabela de `LojaCategorias.html`. */
const categorias = [
  categoria(1, 'Suplementos', 'verde', 18),
  categoria(2, 'Vestuário', 'laranja', 9),
  categoria(3, 'Acessórios', 'roxo', 12),
  categoria(4, 'Bebidas e snacks', 'amarelo', 9),
  categoria(5, 'Aulas avulsas', 'azul', 0, false),
];

const fixture: FixtureDeTela = {
  respostas: [...respostasDaSessao, { caminho: '/loja/categorias', corpo: categorias }],
};

export default fixture;

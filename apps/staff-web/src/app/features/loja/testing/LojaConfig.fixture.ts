import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from './sessao.fixture';

/** Os valores de `LojaConfig.html` (os padrões das regras). */
const regras: Schemas['ConfiguracaoDaLojaDto'] = {
  pix: true,
  cartao: true,
  cartaoParcelasMax: 3,
  pagarNoBalcao: false,
  descontoPlanoAnualPontosBase: 1000,
  cupomPrimeiraCompra: true,
  cupomPrimeiraCompraPontosBase: 500,
  estoqueMinimoPadrao: 5,
  avisarEstoqueBaixo: true,
  bloquearVendaSemEstoque: true,
  retiradaNoBalcao: true,
  entregaNaAcademia: false,
  prazoDeRetiradaDias: 3,
  ordenacaoDaVitrine: 'mais_vendidos',
  mostrarSemEstoque: false,
  emitirNfce: true,
};

const fixture: FixtureDeTela = {
  respostas: [...respostasDaSessao, { caminho: '/loja/configuracoes', corpo: regras }],
};

export default fixture;

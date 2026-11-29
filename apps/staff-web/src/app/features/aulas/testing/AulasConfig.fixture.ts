import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { regras } from './AulasGrade.fixture';
import { respostasDaSessao } from './sessao.fixture';

/** Os valores de `AulasConfig.html` (os padrões das regras). */
const fixture: FixtureDeTela = {
  respostas: [...respostasDaSessao, { caminho: '/aulas/configuracoes', corpo: regras }],
};

export default fixture;

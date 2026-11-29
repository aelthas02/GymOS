import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { progressoNoPasso, respostasDaCarla } from './sessao.fixture';

/** `Passo2.html`: a academia ainda sem planos, com os três modelos sugeridos. */
const fixture: FixtureDeTela = {
  respostas: [
    { caminho: '/primeiros-passos', corpo: progressoNoPasso(2) },
    { caminho: '/planos', corpo: [] },
    ...respostasDaCarla,
  ],
};

export default fixture;

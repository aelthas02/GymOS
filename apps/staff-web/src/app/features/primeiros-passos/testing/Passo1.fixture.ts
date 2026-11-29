import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { progressoNoPasso, respostasDaCarla } from './sessao.fixture';

/** `Passo1.html`: nome e cor da Academia Ritmo, ainda sem logotipo. */
const fixture: FixtureDeTela = {
  respostas: [{ caminho: '/primeiros-passos', corpo: progressoNoPasso(1) }, ...respostasDaCarla],
};

export default fixture;

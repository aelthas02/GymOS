import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { planosDoFixture } from '../../alunos/testing/sessao.fixture';
import { progressoNoPasso, respostasDaCarla } from './sessao.fixture';

/** `Passo5.html`: nenhuma planilha enviada ainda. */
const fixture: FixtureDeTela = {
  respostas: [
    { caminho: '/primeiros-passos', corpo: progressoNoPasso(5) },
    { caminho: '/planos', corpo: planosDoFixture },
    ...respostasDaCarla,
  ],
};

export default fixture;

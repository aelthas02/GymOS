import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { funcionarios, paginaDaEquipe, tiposDeAcesso } from './equipe.fixture';
import { progressoNoPasso, respostasDaCarla } from './sessao.fixture';

/** `Passo3.html`: voltando ao passo 3 com as três pessoas salvas. */
const fixture: FixtureDeTela = {
  respostas: [
    {
      caminho: '/primeiros-passos',
      corpo: progressoNoPasso(3, { funcionarioIds: funcionarios.map((item) => item.id) }),
    },
    { caminho: '/tipos-de-acesso', corpo: tiposDeAcesso },
    { caminho: '/funcionarios?limite=100', corpo: paginaDaEquipe },
    ...respostasDaCarla,
  ],
};

export default fixture;

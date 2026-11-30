import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from '../../../core/testing/sessao.fixture';
import { contratoDoPedro } from '../../plano/testing/AlunoPlano.fixture';

/** Fixture de `/mais` (`AlunoMais.html`). */
export default {
  respostas: [...respostasDaSessao(), { caminho: '/app/contrato', corpo: contratoDoPedro }],
} satisfies FixtureDeTela;

import fixture, {
  credencialDoAlunoLogin,
} from '../../../student-app/src/app/features/entrada/testing/AlunoLogin.fixture';
import { URLS } from '../config';
import { servirFixture } from '../fixture-de-tela';
import { test } from '../teste';

// App do aluno: 390×844 com fator 2 (projetos `mobile`), contra AlunoLogin.html.
// O redesign mudou a tela: fica em `fixme` até existir uma referência nova.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.skip(!info.project.name.startsWith('mobile-'));
});

// O que o service worker busca não passa pelo `page.route` do fixture.
test.use({ serviceWorkers: 'block' });

test.fixme('Entrar no app bate com a referência', async ({
  page,
  expectScreenMatchesReference,
}) => {
  const { naoServidas } = await servirFixture(page, fixture);
  await page.goto(`${URLS.aluno}/entrar`);
  await page.getByLabel('CPF ou e-mail').fill(credencialDoAlunoLogin.identificador);
  await page.getByLabel('Senha').fill(credencialDoAlunoLogin.senha);
  // Sem foco nos campos: o anel de foco não existe na referência.
  await page.locator('body').click({ position: { x: 1, y: 1 } });

  await expectScreenMatchesReference('AlunoLogin', { largura: 390 });
  test.expect(naoServidas).toEqual([]);
});

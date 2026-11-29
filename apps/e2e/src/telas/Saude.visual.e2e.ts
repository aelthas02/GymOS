import type { Page } from '@playwright/test';
import avaliacoes from '../../../staff-web/src/app/features/saude/testing/SaudeAvaliacoes.fixture';
import configuracao from '../../../staff-web/src/app/features/saude/testing/SaudeConfig.fixture';
import { respostasComSaudeDesligada } from '../../../staff-web/src/app/features/saude/testing/sessao.fixture';
import { servirFixture } from '../fixture-de-tela';
import { expect, test } from '../teste';
import { abrir, fotografarTutorial, larguraDoProjeto, tirarFoco } from './ajudas-de-tela';

// Painel: desktop (1280) contra o HTML de referência; tablet (820) com snapshot aprovado no PR.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.skip(!/^(desktop|tablet)-/.test(info.project.name));
});

/** O formulário "Nova avaliação" preenchido como na referência. */
async function preencherNovaAvaliacao(page: Page): Promise<void> {
  await page.getByLabel('Aluno', { exact: true }).fill('Pedro');
  await page
    .getByRole('list', { name: 'Alunos encontrados' })
    .getByRole('button', { name: 'Pedro Almeida' })
    .click();
  await page.getByLabel('Aluno', { exact: true }).fill('Pedro Almeida');
  await page
    .getByRole('list', { name: 'Alunos encontrados' })
    .getByRole('button', { name: 'Pedro Almeida' })
    .click();
  const campos: ReadonlyArray<readonly [rotulo: string, valor: string]> = [
    ['Peso (kg)', '82,4'],
    ['Altura (cm)', '178'],
    ['Gordura (%)', '18,2'],
    ['Massa magra (kg)', '67,4'],
    ['Cintura (cm)', '86'],
    ['Quadril (cm)', '98'],
    ['Braço (cm)', '36'],
    ['Lesões ou restrições', 'Lesão leve no ombro direito'],
  ];
  for (const [rotulo, valor] of campos) {
    await page.getByLabel(rotulo, { exact: true }).fill(valor);
  }
  await expect(page.getByLabel('IMC', { exact: true })).toHaveValue('26,0');
  // O aluno já autorizou: a chave liga sozinha.
  await expect(page.getByRole('switch', { name: 'Aluno autorizou o registro' })).toBeChecked();
  await expect(page.getByRole('list', { name: 'Alunos encontrados' })).toHaveCount(0);
}

test('Saúde (avaliações físicas) bate com a referência', async ({
  page,
  expectScreenMatchesReference,
}, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, avaliacoes, '/saude/avaliacoes', largura, 1100);
  await expect(page.getByText('Bruno Lima')).toBeVisible();
  await preencherNovaAvaliacao(page);
  await tirarFoco(page);

  await expectScreenMatchesReference('SaudeAvaliacoes', { largura });
  expect(naoServidas).toEqual([]);
});

// TutSaude.html é desenhado sobre a aba Nutrição: o overlay das avaliações tem snapshot próprio,
// aprovado no PR (em CI, gerado no contêiner).
test('Tutorial das avaliações mantém o snapshot aprovado', async ({ page }, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, avaliacoes, '/saude/avaliacoes', largura, 1100);
  await expect(page.getByText('Bruno Lima')).toBeVisible();
  await preencherNovaAvaliacao(page);
  await tirarFoco(page);

  const foto = await fotografarTutorial(page, 'Preencha aqui a avaliação do aluno');

  expect(foto).toMatchSnapshot('Saude-tutorial.png', { maxDiffPixelRatio: 0.005 });
  expect(naoServidas).toEqual([]);
});

test('"Ver" abre a avaliação com os dados e o aviso do log de acesso', async ({ page }, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, avaliacoes, '/saude/avaliacoes', largura, 1100);
  await page.getByRole('button', { name: 'Ver', exact: true }).first().click();

  const gaveta = page.getByRole('dialog', { name: 'Pedro Almeida' });
  await expect(gaveta.getByText('Renata Alves')).toBeVisible();
  await expect(gaveta.getByText('Lesão leve no ombro direito')).toBeVisible();
  await expect(gaveta.getByText('log de acesso')).toBeVisible();
  expect(naoServidas).toEqual([]);
});

// SaudeConfig.html tem também Nutrição (T30b) e Personal (T30c): a comparação com a referência é do
// T30c. Aqui, os dois blocos deste ticket.
test('Saúde (configurações) mostra os blocos de avaliações e privacidade', async ({
  page,
}, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, configuracao, '/saude/configuracoes', largura, 1020);

  await expect(page.getByRole('button', { name: /Nutri, professor, gerência/ })).toBeVisible();
  await expect(page.getByLabel('Refazer avaliação a cada (dias)')).toHaveValue('90');
  await tirarFoco(page);
  expect(await page.screenshot({ animations: 'disabled' })).toMatchSnapshot(
    'SaudeConfig-avaliacoes.png',
    { maxDiffPixelRatio: 0.005 },
  );
  expect(naoServidas).toEqual([]);
});

// Critério de aceite: com a flag `saude` desligada, o módulo some do menu e a rota não existe.
test('com o módulo desligado, a Saúde some do menu e da rota', async ({ page }) => {
  await servirFixture(page, { respostas: respostasComSaudeDesligada });
  await page.goto('/saude/avaliacoes');

  await expect(page.getByText('Página não encontrada')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Marketing' })).toBeAttached();
  await expect(page.getByRole('link', { name: 'Saúde', exact: true })).toHaveCount(0);
});

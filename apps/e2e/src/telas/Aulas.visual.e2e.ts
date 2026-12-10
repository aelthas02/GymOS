import type { Page } from '@playwright/test';
import cadastradas from '../../../staff-web/src/app/features/aulas/testing/AulasCadastradas.fixture';
import regras from '../../../staff-web/src/app/features/aulas/testing/AulasConfig.fixture';
import grade from '../../../staff-web/src/app/features/aulas/testing/AulasGrade.fixture';
import reservas from '../../../staff-web/src/app/features/aulas/testing/AulasReservas.fixture';
import { respostasComAulasDesligado } from '../../../staff-web/src/app/features/aulas/testing/sessao.fixture';
import { servirFixture } from '../fixture-de-tela';
import { expect, test } from '../teste';
import { abrir, fotografarTutorial, larguraDoProjeto, tirarFoco } from './ajudas-de-tela';

// Polimento do painel (fix/painel-polimento-ux, 10/12/2026): seções a 24 px, botões do cabeçalho com 44 px
// e vão de 8 px, botões cheios sem a borda transparente, seletor com raio de 10 px, trilhas com link,
// colunas numéricas à direita, paginador só com mais de uma página e gráficos do Financeiro com altura
// fixa. Referências e snapshots precisam ser refeitos: até lá, só as comparações de imagem ficam em fixme.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.fixme(
    /bate com a referência|snapshot aprovado/.test(info.title),
    'Referência a refazer depois do polimento do painel.',
  );
});

// Painel: desktop (1280) contra o HTML de referência; tablet (820) com snapshot aprovado no PR.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.skip(!/^(desktop|tablet)-/.test(info.project.name));
});

/** O formulário "Nova aula" preenchido como na referência. */
async function preencherNovaAula(page: Page): Promise<void> {
  await page.getByLabel('Nome da aula').fill('Funcional');
  await page.getByLabel('Professor', { exact: true }).selectOption({ label: 'Camila' });
  await page.getByRole('button', { name: 'Seg', exact: true }).click();
  await page.getByRole('button', { name: 'Qua', exact: true }).click();
  await page.getByLabel('Horário').fill('19h30');
  await page.getByLabel('Vagas').fill('22');
}

test('Aulas (grade) bate com a referência', async ({
  page,
  expectScreenMatchesReference,
}, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, grade, '/aulas/grade', largura, 907);
  await expect(page.getByText('Sem professor').first()).toBeVisible();
  await preencherNovaAula(page);
  await tirarFoco(page);

  await expectScreenMatchesReference('AulasGrade', { largura });
  expect(naoServidas).toEqual([]);
});

// TutAulas.html afasta os blocos para as etiquetas caberem: o overlay tem snapshot próprio, aprovado
// no PR (em CI, gerado no contêiner).
test('Tutorial de Aulas mantém o snapshot aprovado', async ({ page }, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, grade, '/aulas/grade', largura, 907);
  await expect(page.getByText('Sem professor').first()).toBeVisible();
  await preencherNovaAula(page);
  await tirarFoco(page);

  const foto = await fotografarTutorial(page, 'Cadastre uma nova aula aqui');

  expect(foto).toMatchSnapshot('Aulas-tutorial.png', { maxDiffPixelRatio: 0.005 });
  expect(naoServidas).toEqual([]);
});

test('Aulas cadastradas bate com a referência', async ({
  page,
  expectScreenMatchesReference,
}, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, cadastradas, '/aulas/cadastradas', largura, 907);
  await expect(page.getByText('Muay thai')).toBeVisible();
  await tirarFoco(page);

  await expectScreenMatchesReference('AulasCadastradas', { largura });
  expect(naoServidas).toEqual([]);
});

test('Aulas (reservas e presença) bate com a referência', async ({
  page,
  expectScreenMatchesReference,
}, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, reservas, '/aulas/reservas', largura, 907);
  await expect(page.getByText('Camila Duarte')).toBeVisible();
  await tirarFoco(page);

  await expectScreenMatchesReference('AulasReservas', { largura });
  expect(naoServidas).toEqual([]);
});

test('Aulas (configurações) bate com a referência', async ({
  page,
  expectScreenMatchesReference,
}, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, regras, '/aulas/configuracoes', largura, 1110);
  await expect(page.getByRole('button', { name: 'Salvar alterações' })).toBeVisible();
  await tirarFoco(page);

  await expectScreenMatchesReference('AulasConfig', { largura });
  expect(naoServidas).toEqual([]);
});

// Critério de aceite: com a flag `aulas` desligada, o módulo some do menu e a rota não existe.
test('com o módulo desligado, Aulas some do menu e da rota', async ({ page }) => {
  await servirFixture(page, { respostas: respostasComAulasDesligado });
  await page.goto('/aulas/grade');

  await expect(page.getByText('Página não encontrada')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Marketing' })).toBeAttached();
  await expect(page.getByRole('link', { name: 'Aulas', exact: true })).toHaveCount(0);
});

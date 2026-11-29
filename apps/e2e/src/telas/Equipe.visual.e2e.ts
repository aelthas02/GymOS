import type { Page } from '@playwright/test';
import equipe, {
  funcionarioDoPainel,
} from '../../../staff-web/src/app/features/equipe/testing/Equipe.fixture';
import { expect, test } from '../teste';
import { abrir, fotografarTutorial, larguraDoProjeto, tirarFoco } from './ajudas-de-tela';

// Painel: desktop (1280) contra o HTML de referência; tablet (820) com snapshot aprovado no PR.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.skip(!/^(desktop|tablet)-/.test(info.project.name));
});

/**
 * Limiar de 1% (o padrão é 0,5%): o rodapé do `ui-table` tem o paginador, o `ui-select` tem seta e o
 * avatar usa outra cor (0,87% medido). Fica registrado em docs/design/inconsistencias.md.
 */
const LIMIAR_DA_EQUIPE = 0.01;

/** Preenche o painel como `Equipe.html` o mostra. */
async function preencherPainelDaEquipe(page: Page): Promise<void> {
  await expect(page.getByText('Diego Martins')).toBeVisible();
  await page.getByLabel('Nome completo').fill(funcionarioDoPainel.nome);
  await page
    .getByLabel('Cargo', { exact: true })
    .selectOption({ label: funcionarioDoPainel.cargo });
  await page.getByLabel('Telefone').fill(funcionarioDoPainel.telefone);
  await page
    .getByLabel('Tipo de acesso ao sistema')
    .selectOption({ label: funcionarioDoPainel.tipoDeAcesso });
  await page.getByLabel('E-mail de login').fill(funcionarioDoPainel.email);
}

test('Equipe bate com a referência', async ({ page, expectScreenMatchesReference }, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, equipe, '/equipe', largura, 960);
  await preencherPainelDaEquipe(page);
  await tirarFoco(page);

  await expectScreenMatchesReference('Equipe', { largura, limiar: LIMIAR_DA_EQUIPE });
  expect(naoServidas).toEqual([]);
});

// TutEquipe.html não serve de baseline pixel a pixel: o protótipo afasta os blocos para as etiquetas
// caberem e o TutorialOverlay (T27) desenha por cima da tela real, sem deslocá-la. O overlay tem
// snapshot próprio, aprovado no PR (em CI, gerado no contêiner).
test('Tutorial de Equipe mantém o snapshot aprovado', async ({ page }, info) => {
  const naoServidas = await abrir(
    page,
    equipe,
    '/equipe',
    larguraDoProjeto(info.project.name),
    960,
  );
  await preencherPainelDaEquipe(page);
  await tirarFoco(page);
  expect(await fotografarTutorial(page, 'Cadastre ou edite um funcionário aqui')).toMatchSnapshot(
    'Equipe-tutorial.png',
    {
      maxDiffPixelRatio: 0.005,
    },
  );
  expect(naoServidas).toEqual([]);
});

test('Escolher "Sem acesso" esconde o e-mail de login e voltar para Professor o exige', async ({
  page,
}, info) => {
  const naoServidas = await abrir(
    page,
    equipe,
    '/equipe',
    larguraDoProjeto(info.project.name),
    960,
  );
  const tipo = page.getByLabel('Tipo de acesso ao sistema');
  const email = page.getByLabel('E-mail de login');

  await tipo.selectOption({ label: 'Professor' });
  await expect(email).toBeVisible();
  await tipo.selectOption({ label: 'Sem acesso' });
  await expect(email).toHaveCount(0);
  await tipo.selectOption({ label: 'Professor' });
  await page.getByLabel('Nome completo').fill('Bruna Teixeira');
  await page.getByRole('button', { name: 'Salvar funcionário' }).click();
  await expect(page.getByText('Campo obrigatório.')).toBeVisible();
  expect(naoServidas).toEqual([]);
});

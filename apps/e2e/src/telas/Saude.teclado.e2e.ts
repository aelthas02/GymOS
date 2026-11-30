import {
  TAMANHOS_DO_TECLADO,
  abrirTeclado,
  expectVisivelNaAreaVisivel,
  fecharTeclado,
  instalarTeclado,
  type ModoDeTeclado,
} from '@gymos/shared-testing';
import avaliacoes from '../../../staff-web/src/app/features/saude/testing/SaudeAvaliacoes.fixture';
import nutricao from '../../../staff-web/src/app/features/saude/testing/SaudeNutricao.fixture';
import { servirFixture } from '../fixture-de-tela';
import { expect, test } from '../teste';

// Formulário "Nova avaliação" com o teclado virtual (T10) em 390×844 e 820×1180, nos dois modos: cada
// campo focado continua visível. Roda nos projetos de desktop, que redimensionam a janela.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.skip(!info.project.name.startsWith('desktop'));
});

const TAMANHOS = TAMANHOS_DO_TECLADO.filter((tamanho) =>
  ['iphone-retrato', 'tablet-retrato'].includes(tamanho.nome),
);

const CAMPOS = [
  'Aluno',
  'Peso (kg)',
  'Altura (cm)',
  'Gordura (%)',
  'Massa magra (kg)',
  'Cintura (cm)',
  'Quadril (cm)',
  'Braço (cm)',
  'Lesões ou restrições',
];

for (const modo of ['android', 'ios'] as const satisfies readonly ModoDeTeclado[]) {
  test.describe(`Nova avaliação · teclado ${modo}`, () => {
    for (const tamanho of TAMANHOS) {
      test(`${tamanho.nome}: o campo focado fica visível`, async ({ page }) => {
        await page.setViewportSize({ width: tamanho.largura, height: tamanho.altura });
        await instalarTeclado(page, modo);
        const { naoServidas } = await servirFixture(page, avaliacoes);
        await page.goto('/saude/avaliacoes');
        await expect(page.getByText('Bruno Lima')).toBeVisible();

        for (const rotulo of CAMPOS) {
          const campo = page.getByLabel(rotulo, { exact: true });
          await campo.focus();
          await abrirTeclado(page, modo, tamanho);
          await page.waitForTimeout(500); // atraso da rolagem (300 ms) + folga

          await expectVisivelNaAreaVisivel(campo);
          await campo.blur();
          await fecharTeclado(page, modo, tamanho);
        }
        expect(naoServidas).toEqual([]);
      });
    }
  });
}

const CAMPOS_DO_PLANO = ['Aluno', 'Objetivo', 'Calorias por dia (kcal)', 'Orientações'];

for (const modo of ['android', 'ios'] as const satisfies readonly ModoDeTeclado[]) {
  test.describe(`Novo plano alimentar · teclado ${modo}`, () => {
    for (const tamanho of TAMANHOS) {
      test(`${tamanho.nome}: o campo focado fica visível`, async ({ page }) => {
        await page.setViewportSize({ width: tamanho.largura, height: tamanho.altura });
        await instalarTeclado(page, modo);
        const { naoServidas } = await servirFixture(page, nutricao);
        await page.goto('/saude/nutricao');
        await page.getByRole('button', { name: 'Novo plano alimentar' }).click();
        const janela = page.getByRole('dialog', { name: 'Novo plano alimentar' });

        for (const rotulo of CAMPOS_DO_PLANO) {
          const campo = janela.getByLabel(rotulo, { exact: true });
          await campo.focus();
          await abrirTeclado(page, modo, tamanho);
          await page.waitForTimeout(500); // atraso da rolagem (300 ms) + folga

          await expectVisivelNaAreaVisivel(campo);
          await campo.blur();
          await fecharTeclado(page, modo, tamanho);
        }
        expect(naoServidas).toEqual([]);
      });
    }
  });
}

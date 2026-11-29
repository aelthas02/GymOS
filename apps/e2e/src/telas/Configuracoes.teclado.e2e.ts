import {
  TAMANHOS_DO_TECLADO,
  abrirTeclado,
  expectVisivelNaAreaVisivel,
  fecharTeclado,
  instalarTeclado,
  type ModoDeTeclado,
} from '@gymos/shared-testing';
import configuracoes from '../../../staff-web/src/app/features/configuracoes/testing/Configuracoes.fixture';
import { servirFixture } from '../fixture-de-tela';
import { expect, test } from '../teste';

// Blocos longos de Configurações com o teclado virtual (T10) em 390×844 e 820×1180, nos dois modos:
// o último campo de texto de cada um continua visível. Roda nos projetos de desktop, que
// redimensionam a janela no próprio teste.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.skip(!info.project.name.startsWith('desktop'));
});

const TAMANHOS = TAMANHOS_DO_TECLADO.filter((tamanho) =>
  ['iphone-retrato', 'tablet-retrato'].includes(tamanho.nome),
);

/** Último campo de texto de cada bloco longo (e o único de Identidade). */
const CAMPOS = [
  'Nome no app',
  'Queda de frequência (%)',
  'Alíquota ISS',
  'Reativar sem nova adesão até (dias)',
];

for (const modo of ['android', 'ios'] as const satisfies readonly ModoDeTeclado[]) {
  test.describe(`Configurações · teclado ${modo}`, () => {
    for (const tamanho of TAMANHOS) {
      test(`${tamanho.nome}: o campo focado fica visível`, async ({ page }) => {
        await page.setViewportSize({ width: tamanho.largura, height: tamanho.altura });
        await instalarTeclado(page, modo);
        await servirFixture(page, configuracoes);
        await page.goto('/configuracoes');
        await expect(page.getByLabel('Razão social')).toHaveValue('Academia Ritmo Ltda');
        await expect(page.getByText('27 alunos')).toBeVisible();
        await expect(page.getByLabel('Tolerância de atraso (dias)')).toHaveValue('7');

        for (const rotulo of CAMPOS) {
          const campo = page.getByLabel(rotulo);
          await campo.focus();
          await abrirTeclado(page, modo, tamanho);
          await page.waitForTimeout(500); // atraso da rolagem (300 ms) + folga

          await expectVisivelNaAreaVisivel(campo);
          await campo.blur();
          await fecharTeclado(page, modo, tamanho);
        }
      });
    }
  });
}

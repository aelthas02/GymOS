import {
  TAMANHOS_DO_TECLADO,
  abrirTeclado,
  expectVisivelNaAreaVisivel,
  fecharTeclado,
  instalarTeclado,
  type ModoDeTeclado,
} from '@gymos/shared-testing';
import produtos from '../../../staff-web/src/app/features/loja/testing/LojaProdutos.fixture';
import { servirFixture } from '../fixture-de-tela';
import { expect, test } from '../teste';

// Formulário de produto com o teclado virtual (T10) em 390×844 e 820×1180, nos dois modos: cada campo
// de texto focado continua visível. Roda nos projetos de desktop, que redimensionam a janela.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.skip(!info.project.name.startsWith('desktop'));
});

const TAMANHOS = TAMANHOS_DO_TECLADO.filter((tamanho) =>
  ['iphone-retrato', 'tablet-retrato'].includes(tamanho.nome),
);

const CAMPOS = [
  'Nome do produto',
  'Código (SKU)',
  'Preço (R$)',
  'Custo (R$)',
  'Estoque',
  'Descrição',
];

for (const modo of ['android', 'ios'] as const satisfies readonly ModoDeTeclado[]) {
  test.describe(`Novo produto · teclado ${modo}`, () => {
    for (const tamanho of TAMANHOS) {
      test(`${tamanho.nome}: o campo focado fica visível`, async ({ page }) => {
        await page.setViewportSize({ width: tamanho.largura, height: tamanho.altura });
        await instalarTeclado(page, modo);
        const { naoServidas } = await servirFixture(page, produtos);
        await page.goto('/loja/produtos');
        await expect(page.getByText('Luva de treino')).toBeVisible();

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

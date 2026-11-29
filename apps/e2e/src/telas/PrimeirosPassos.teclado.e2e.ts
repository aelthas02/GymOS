import {
  TAMANHOS_DO_TECLADO,
  abrirTeclado,
  expectVisivelNaAreaVisivel,
  fecharTeclado,
  instalarTeclado,
  type ModoDeTeclado,
} from '@gymos/shared-testing';
import passo2 from '../../../staff-web/src/app/features/primeiros-passos/testing/Passo2.fixture';
import passo3 from '../../../staff-web/src/app/features/primeiros-passos/testing/Passo3.fixture';
import { servirFixture } from '../fixture-de-tela';
import { expect, test } from '../teste';

// Passos 2 e 3 com o teclado virtual (T10) em 390×844 e 820×1180, nos dois modos: o último campo de
// texto continua visível. Roda nos projetos de desktop, que redimensionam a janela no próprio teste.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.skip(!info.project.name.startsWith('desktop'));
});

const TAMANHOS = TAMANHOS_DO_TECLADO.filter((tamanho) =>
  ['iphone-retrato', 'tablet-retrato'].includes(tamanho.nome),
);

const FORMULARIOS = [
  { passo: 2, fixture: passo2, grupo: 'Plano 3', campo: 'Parcelas', novo: false },
  // As pessoas salvas não se editam: o campo testado é o da última linha adicionada.
  { passo: 3, fixture: passo3, grupo: 'Pessoa 4', campo: 'E-mail', novo: true },
] as const;

for (const modo of ['android', 'ios'] as const satisfies readonly ModoDeTeclado[]) {
  test.describe(`Primeiros passos · teclado ${modo}`, () => {
    for (const tamanho of TAMANHOS) {
      for (const formulario of FORMULARIOS) {
        test(`${tamanho.nome}, passo ${formulario.passo}: o campo focado fica visível`, async ({
          page,
        }) => {
          await page.setViewportSize({ width: tamanho.largura, height: tamanho.altura });
          await instalarTeclado(page, modo);
          await servirFixture(page, formulario.fixture);
          await page.goto(`/primeiros-passos/${formulario.passo}`);
          if (formulario.novo) {
            await page.getByRole('button', { name: 'Adicionar pessoa' }).click();
          }
          const campo = page
            .getByRole('group', { name: formulario.grupo })
            .getByLabel(formulario.campo, { exact: true });
          await expect(campo).toBeVisible();

          await campo.focus();
          await abrirTeclado(page, modo, tamanho);
          await page.waitForTimeout(500); // atraso da rolagem (300 ms) + folga

          await expectVisivelNaAreaVisivel(campo);
          await campo.blur();
          await fecharTeclado(page, modo, tamanho);
        });
      }
    }
  });
}

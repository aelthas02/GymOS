import type { Page } from '@playwright/test';
import { servirFixture, type FixtureDeTela } from '../fixture-de-tela';

export const larguraDoProjeto = (nome: string): number => (nome.startsWith('tablet') ? 820 : 1280);

/** O shell tem o item "Sair" (T14), que o protótipo não tem: some só aqui, para a barra caber na referência. */
export async function tirarFoco(page: Page): Promise<void> {
  await page.addStyleTag({ content: 'nav a[href="/sair"]{display:none!important}' });
  // Sem foco nos campos: o anel de foco não existe na referência.
  await page.locator('body').click({ position: { x: 1, y: 1 } });
}

/**
 * O protótipo termina com "Tela ilustrativa, dados fictícios.", que não existe no produto: o teste a
 * acrescenta ao fim da página, para a altura e o resto da tela serem comparáveis.
 */
async function acrescentarNotaDoPrototipo(page: Page): Promise<void> {
  await page.evaluate(() => {
    const nota = document.createElement('p');
    nota.textContent = 'Tela ilustrativa, dados fictícios.';
    nota.style.cssText = 'margin:0;font-size:12px;color:#4A5A6B';
    document.querySelector('main')?.append(nota);
  });
}

/** Serve o fixture, abre a tela na altura da referência e devolve as chamadas sem resposta no fixture. */
export async function abrir(
  page: Page,
  fixture: FixtureDeTela,
  caminho: string,
  largura: number,
  altura: number,
): Promise<string[]> {
  // As telas de referência são páginas com altura mínima: o painel ocupa a janela inteira.
  if (largura === 1280) {
    await page.setViewportSize({ width: 1280, height: altura });
  }
  const { naoServidas } = await servirFixture(page, fixture);
  await page.goto(caminho);
  await page.locator('main').waitFor();
  await acrescentarNotaDoPrototipo(page);
  return naoServidas;
}

/**
 * Abre o tutorial pelo "?" e fotografa a tela inteira. A janela ganha a altura da página ANTES de abrir:
 * `fullPage` redimensiona a janela com o overlay aberto, e ele às vezes mede os blocos antes de o shell
 * se reacomodar (falha intermitente no tablet).
 */
export async function fotografarTutorial(page: Page, etiqueta: string): Promise<Buffer> {
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  const largura = page.viewportSize()?.width ?? 1280;
  await page.setViewportSize({ width: largura, height: altura });
  await page.addStyleTag({
    content: '*,*::before,*::after{animation:none!important;transition:none!important}',
  });
  await page.getByRole('button', { name: 'Ajuda' }).click();
  await page.getByText(etiqueta).waitFor();
  return page.screenshot({ animations: 'disabled' });
}

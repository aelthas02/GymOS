import type { Page } from '@playwright/test';
import aoVivo, {
  acessosDoFluxo,
} from '../../../staff-web/src/app/features/acesso/testing/AcessoAoVivo.fixture';
import catraca from '../../../staff-web/src/app/features/acesso/testing/AcessoCatraca.fixture';
import historico from '../../../staff-web/src/app/features/acesso/testing/AcessoHistorico.fixture';
import { servirFixture, type FixtureDeTela } from '../fixture-de-tela';
import { expect, test } from '../teste';

// Painel: desktop (1280) contra o HTML de referência; tablet (820) com snapshot aprovado no PR.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.skip(!/^(desktop|tablet)-/.test(info.project.name));
});

const larguraDoProjeto = (nome: string): number => (nome.startsWith('tablet') ? 820 : 1280);

/**
 * `route.fulfill` não deixa a resposta aberta, então o SSE é servido por um `fetch` do navegador:
 * manda os acessos e fica conectado, como o servidor real.
 */
async function servirFluxo(page: Page): Promise<void> {
  const corpo = acessosDoFluxo.map((acesso) => `data: ${JSON.stringify(acesso)}\n\n`).join('');
  await page.addInitScript((eventos) => {
    const original = window.fetch.bind(window);
    window.fetch = (entrada, opcoes) =>
      String(entrada).endsWith('/api/acesso/ao-vivo/stream')
        ? Promise.resolve(
            new Response(
              new ReadableStream({
                start: (fluxo) => fluxo.enqueue(new TextEncoder().encode(eventos)),
              }),
              { headers: { 'content-type': 'text/event-stream' } },
            ),
          )
        : original(entrada, opcoes);
  }, corpo);
}

/** Troca textos do protótipo que dependem de dado que a API ainda não tem (ou de outra regra). */
async function trocarTextos(
  pagina: Page,
  trocas: readonly (readonly [string, string])[],
): Promise<void> {
  const naoAchados = await pagina.evaluate((pares) => {
    const faltam = new Set(pares.map(([de]) => de));
    const textos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let no = textos.nextNode(); no; no = textos.nextNode()) {
      for (const [de, para] of pares) {
        if (no.textContent?.trim() === de) {
          no.textContent = para;
          faltam.delete(de);
        }
      }
    }
    return [...faltam];
  }, trocas);
  expect(naoAchados, 'textos do protótipo não encontrados').toEqual([]);
}

/**
 * "Check-ins por dia da semana" não tem endpoint: o desenho do cartão sai das duas imagens, sem
 * mudar o layout.
 */
async function esconderGraficoDaSemana(pagina: Page): Promise<void> {
  await pagina.evaluate(() => {
    const titulo = [...document.querySelectorAll('h2')].find(
      (h2) => h2.textContent?.trim() === 'Check-ins por dia da semana',
    );
    const desenho = titulo?.closest('section')?.lastElementChild as HTMLElement | null;
    if (!desenho) {
      throw new Error('Cartão "Check-ins por dia da semana" não encontrado.');
    }
    desenho.style.visibility = 'hidden';
  });
}

/** O protótipo termina com "Tela ilustrativa, dados fictícios.": o teste a acrescenta à página. */
async function acrescentarNotaDoPrototipo(page: Page, hospedeiro: string): Promise<void> {
  await page.evaluate((seletor) => {
    const nota = document.createElement('p');
    nota.textContent = 'Tela ilustrativa, dados fictícios.';
    nota.style.cssText = 'margin:0;font-size:12px;color:#4A5A6B';
    document.querySelector(seletor)?.append(nota);
  }, hospedeiro);
}

async function abrir(
  page: Page,
  fixture: FixtureDeTela,
  caminho: string,
  largura: number,
  altura: number,
): Promise<string[]> {
  if (largura === 1280) {
    // A janela tem a altura da referência, para a barra lateral do shell cobrir a página como nela.
    await page.setViewportSize({ width: 1280, height: altura });
  }
  const { naoServidas } = await servirFixture(page, fixture);
  await page.goto(caminho);
  // O shell tem o item "Sair" (T14), que o protótipo não tem.
  await page.addStyleTag({ content: 'nav a[href="/sair"]{display:none!important}' });
  return naoServidas;
}

async function abrirAoVivo(page: Page, largura: number): Promise<string[]> {
  await servirFluxo(page);
  const naoServidas = await abrir(page, aoVivo, '/acesso/ao-vivo', largura, 1050);
  await expect(page.getByRole('cell', { name: 'Paulo Reis' })).toBeVisible();
  await expect(page.getByText('Até 07:42')).toBeVisible();
  await expect(page.getByText('3 acessos negados hoje.')).toBeVisible();
  return naoServidas;
}

test('Acessos ao vivo bate com a referência', async ({
  page,
  expectScreenMatchesReference,
}, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrirAoVivo(page, largura);
  // Os seis acessos chegaram pelo fluxo: o mais novo no topo e os totais somados.
  await expect(page.getByRole('row').nth(1)).toContainText('Paulo Reis');
  await expect(page.getByText('86', { exact: true })).toBeVisible();
  if (largura === 1280) {
    await acrescentarNotaDoPrototipo(page, 'app-ao-vivo-page');
  }

  await expectScreenMatchesReference('AcessoAoVivo', {
    largura,
    relogio: aoVivo.relogio,
    // A API não informa quem está dentro, a capacidade, os dias de atraso do negado nem o motivo
    // do total de negados; o gráfico é a média dos últimos 30 dias.
    prepararReferencia: (referencia) =>
      trocarTextos(referencia, [
        ['41', '—'],
        ['Capacidade 120', 'Contagem ainda não disponível'],
        ['Pessoas por horário, hoje', 'Média de entradas por horário nos últimos 30 dias'],
        [
          'Rafael Souza tentou entrar com mensalidade em atraso (6 dias). Avise a recepção.',
          'Rafael Souza tentou entrar com mensalidade em atraso. Avise a recepção.',
        ],
        ['3 acessos negados hoje por plano vencido.', '3 acessos negados hoje.'],
      ]),
  });
  expect(naoServidas).toEqual([]);
});

// TutAcesso.html afasta os blocos (72 px no topo e 60 entre eles) para as etiquetas caberem, e o
// TutorialOverlay (T27) desenha sobre a tela real: o overlay tem snapshot próprio, aprovado no PR.
test('Tutorial de Acesso e frequência mantém o snapshot aprovado', async ({ page }, info) => {
  const naoServidas = await abrirAoVivo(page, larguraDoProjeto(info.project.name));
  // A janela fica da altura da página: as marcas do overlay são fixas, e a captura da página inteira
  // disputaria com a remedição delas quando há rolagem (no tablet).
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: larguraDoProjeto(info.project.name), height: altura });
  await page.getByRole('button', { name: 'Ajuda' }).click();
  await expect(page.getByText('Cada entrada na hora: método e resultado')).toBeVisible();
  await expect(page.getByText('Lotação ao longo do dia')).toBeVisible();
  await page.addStyleTag({
    content: '*,*::before,*::after{animation:none!important;transition:none!important}',
  });

  expect(await page.screenshot({ fullPage: true, animations: 'disabled' })).toMatchSnapshot(
    'Acesso-tutorial.png',
    { maxDiffPixelRatio: 0.005 },
  );
  expect(naoServidas).toEqual([]);
});

test('Histórico de frequência bate com a referência', async ({
  page,
  expectScreenMatchesReference,
}, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, historico, '/acesso/historico', largura, 1000);
  await expect(page.getByText('Juliana Prado', { exact: true })).toBeVisible();
  await expect(page.getByText('Sem vir há 15 dias')).toBeVisible();
  if (largura === 1280) {
    await acrescentarNotaDoPrototipo(page, 'app-historico-page');
    await esconderGraficoDaSemana(page);
  }

  await expectScreenMatchesReference('AcessoHistorico', {
    largura,
    prepararReferencia: async (referencia) => {
      // "Treina bem" e "Segunda a sexta" não têm dado nem regra na API.
      await trocarTextos(referencia, [
        ['Treina bem', 'Regular'],
        ['Segunda a sexta', 'Média dos últimos 30 dias'],
      ]);
      await esconderGraficoDaSemana(referencia);
    },
  });
  expect(naoServidas).toEqual([]);
});

test('Catraca e dispositivos bate com a referência', async ({
  page,
  expectScreenMatchesReference,
}, info) => {
  const largura = larguraDoProjeto(info.project.name);
  const naoServidas = await abrir(page, catraca, '/acesso/catraca', largura, 927);
  await expect(page.getByText('Offline há 2h')).toBeVisible();
  await expect(page.getByText('Última sincronização há 1 minuto.')).toBeVisible();
  await expect(page.getByText('Após 7 dias')).toBeVisible();
  await page.getByLabel('Aluno').fill('Paulo');
  await page.getByRole('button', { name: 'Paulo Reis' }).click();
  // Sem foco no campo: o anel de foco não existe na referência.
  await page.locator('body').click({ position: { x: 1, y: 1 } });
  if (largura === 1280) {
    await acrescentarNotaDoPrototipo(page, 'app-catraca-page');
  }

  await expectScreenMatchesReference('AcessoCatraca', { largura });
  expect(naoServidas).toEqual([]);
});

import type { Page } from '@playwright/test';
import avisos from '../../../student-app/src/app/features/avisos/testing/AlunoAvisos.fixture';
import desempenho from '../../../student-app/src/app/features/desempenho/testing/AlunoDesempenho.fixture';
import inicio from '../../../student-app/src/app/features/inicio/testing/Aluno.fixture';
import mais from '../../../student-app/src/app/features/mais/testing/AlunoMais.fixture';
import plano from '../../../student-app/src/app/features/plano/testing/AlunoPlano.fixture';
import treino from '../../../student-app/src/app/features/treino/testing/AlunoTreino.fixture';
import { URLS, VIEWPORTS } from '../config';
import { type FixtureDeTela, servirFixture } from '../fixture-de-tela';
import { expect, test } from '../teste';

// App do aluno (T33): 390×844 com fator 2 (projetos `mobile`), contra as telas `Aluno*.html`.
// O redesign (paleta pela cor da academia, cabeçalho e cartões) mudou todas as telas: a comparação
// fica em `fixme` até existirem referências novas. O teste do tablet continua valendo.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.skip(!info.project.name.startsWith('mobile-'));
});

// O que o service worker busca não passa pelo `page.route` do fixture.
test.use({ serviceWorkers: 'block' });

interface TelaDoApp {
  tela: string;
  rota: string;
  fixture: FixtureDeTela;
  /** O texto que mostra que os dados chegaram. */
  pronta: string;
  prepararReferencia?: (pagina: Page) => Promise<void>;
}

const TELAS: readonly TelaDoApp[] = [
  {
    tela: 'Aluno',
    rota: '/',
    fixture: inicio,
    pronta: 'Seu plano vence em 14/dez.',
    // A API de aulas não guarda a vaga (a bike) da reserva.
    prepararReferencia: async (pagina) => {
      await pagina.getByText('Bike 12 reservada').evaluate((elemento) => {
        elemento.textContent = 'Hoje, sua vaga está reservada';
      });
    },
  },
  {
    tela: 'AlunoTreino',
    rota: '/treino',
    fixture: treino,
    pronta: '2 de 6 exercícios feitos',
    // O botão preso no rodapé saiu do app: cobria os exercícios.
    prepararReferencia: async (pagina) => {
      await pagina.getByText('Continuar treino').evaluate((elemento) => elemento.remove());
    },
  },
  {
    tela: 'AlunoDesempenho',
    rota: '/desempenho',
    fixture: desempenho,
    pronta: '4 semanas seguidas',
  },
  { tela: 'AlunoPlano', rota: '/plano', fixture: plano, pronta: 'Vence em 14/dez' },
  { tela: 'AlunoMais', rota: '/mais', fixture: mais, pronta: 'Plano mensal, aluno desde 2025' },
  { tela: 'AlunoAvisos', rota: '/avisos', fixture: avisos, pronta: 'Manutenção da piscina' },
];

async function abrir(page: Page, tela: TelaDoApp): Promise<string[]> {
  // Os convites de instalar o app e de ativar o push não existem nas referências.
  await page.addInitScript(() => {
    localStorage.setItem('gymos.aluno.push-dispensado', 'true');
    localStorage.setItem('gymos.aluno.instalacao-dispensada', 'true');
  });
  const { naoServidas } = await servirFixture(page, tela.fixture);
  await page.goto(`${URLS.aluno}${tela.rota}`);
  await expect(page.getByText(tela.pronta).first()).toBeVisible();
  // "Voltar", "Finalizar treino" e Pausa/Evolução entraram depois das referências.
  await page.addStyleTag({
    content: '.voltar, .finalizar, .extras { display: none !important; }',
  });
  return naoServidas;
}

for (const tela of TELAS) {
  test.fixme(`${tela.tela} bate com a referência`, async ({
    page,
    expectScreenMatchesReference,
  }) => {
    const naoServidas = await abrir(page, tela);
    await expectScreenMatchesReference(tela.tela, {
      largura: 390,
      ...(tela.prepararReferencia ? { prepararReferencia: tela.prepararReferencia } : {}),
    });
    expect(naoServidas).toEqual([]);
  });

  test(`${tela.tela} cabe no tablet de 820 px`, async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.tablet);
    await abrir(page, tela);
    const sobra = await page
      .locator('main')
      .evaluate((main) => main.scrollWidth - main.clientWidth);
    expect(sobra).toBeLessThanOrEqual(0);
    // O conteúdo fica numa coluna central; a barra de abas ocupa a largura toda.
    const coluna = await page.locator('main .coluna').boundingBox();
    expect(coluna?.width).toBeLessThanOrEqual(640);
    await expect(page.getByRole('navigation', { name: 'Menu do aluno' })).toBeVisible();
  });
}

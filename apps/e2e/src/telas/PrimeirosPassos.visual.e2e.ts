import type { Page } from '@playwright/test';
import passo1 from '../../../staff-web/src/app/features/primeiros-passos/testing/Passo1.fixture';
import passo2 from '../../../staff-web/src/app/features/primeiros-passos/testing/Passo2.fixture';
import passo3 from '../../../staff-web/src/app/features/primeiros-passos/testing/Passo3.fixture';
import passo4 from '../../../staff-web/src/app/features/primeiros-passos/testing/Passo4.fixture';
import passo5 from '../../../staff-web/src/app/features/primeiros-passos/testing/Passo5.fixture';
import passoFim from '../../../staff-web/src/app/features/primeiros-passos/testing/PassoFim.fixture';
import type { FixtureDeTela } from '../fixture-de-tela';
import { expect, test } from '../teste';
import { abrir, larguraDoProjeto, tirarFoco } from './ajudas-de-tela';

// Primeiros passos: desktop (1280) contra Passo1..5.html e PassoFim.html; tablet (820) com snapshot.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  test.skip(!/^(desktop|tablet)-/.test(info.project.name));
});

interface Tela {
  readonly nome: string;
  readonly caminho: string;
  readonly fixture: FixtureDeTela;
  /** O último dado que a tela mostra. */
  readonly pronta: (page: Page) => Promise<void>;
  readonly prepararReferencia?: (referencia: Page) => Promise<void>;
}

/** "Baixar agente" fica oculto até existir o instalador (T24b): sai também da referência. */
async function tirarBaixarAgente(referencia: Page): Promise<void> {
  await referencia
    .getByRole('button', { name: 'Baixar agente' })
    .evaluate((botao) => botao.remove());
}

const TELAS: readonly Tela[] = [
  {
    nome: 'Passo1',
    caminho: '/primeiros-passos/1',
    fixture: passo1,
    pronta: (page) => expect(page.getByLabel('Nome da academia')).toHaveValue('Academia Ritmo'),
  },
  {
    nome: 'Passo2',
    caminho: '/primeiros-passos/2',
    fixture: passo2,
    pronta: (page) => expect(page.getByRole('checkbox', { name: 'Usar Anual' })).toBeChecked(),
  },
  {
    nome: 'Passo3',
    caminho: '/primeiros-passos/3',
    fixture: passo3,
    pronta: (page) =>
      expect(page.getByRole('group', { name: 'Pessoa 3' }).getByLabel('E-mail')).toHaveValue(
        'diego@academiaritmo.com',
      ),
  },
  {
    nome: 'Passo4',
    caminho: '/primeiros-passos/4',
    fixture: passo4,
    pronta: (page) => expect(page.getByText('4F7-92K')).toBeVisible(),
    prepararReferencia: tirarBaixarAgente,
  },
  {
    nome: 'Passo5',
    caminho: '/primeiros-passos/5',
    fixture: passo5,
    pronta: (page) => expect(page.getByText('Arraste a planilha de alunos aqui')).toBeVisible(),
  },
  {
    nome: 'PassoFim',
    caminho: '/primeiros-passos/fim',
    fixture: passoFim,
    pronta: (page) =>
      expect(page.getByText('300 alunos importados, 12 linhas para corrigir')).toBeVisible(),
  },
];

for (const tela of TELAS) {
  test(`${tela.nome} bate com a referência`, async ({
    page,
    expectScreenMatchesReference,
  }, info) => {
    const largura = larguraDoProjeto(info.project.name);
    const naoServidas = await abrir(page, tela.fixture, tela.caminho, largura, 900);
    await tela.pronta(page);
    await tirarFoco(page);

    await expectScreenMatchesReference(tela.nome, {
      largura,
      prepararReferencia: tela.prepararReferencia,
    });
    expect(naoServidas).toEqual([]);
  });
}

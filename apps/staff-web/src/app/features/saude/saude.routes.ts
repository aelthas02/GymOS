import type { Routes } from '@angular/router';

const emBreve = () => import('./pages/em-breve.page').then((m) => m.SaudeEmBrevePage);

/**
 * Módulo Saúde: chunk próprio, atrás da flag `saude` (guarda na rota raiz). Shell com quatro abas;
 * Personal trainer (T30c) troca a página provisória.
 */
export default [
  { path: '', pathMatch: 'full', redirectTo: 'nutricao' },
  {
    path: 'nutricao',
    title: 'Saúde',
    loadComponent: () => import('./pages/nutricao.page').then((m) => m.NutricaoPage),
  },
  {
    path: 'avaliacoes',
    title: 'Saúde',
    loadComponent: () => import('./pages/avaliacoes.page').then((m) => m.AvaliacoesPage),
  },
  {
    path: 'personal',
    title: 'Personal trainer',
    data: { aba: 'Personal trainer', semReferencia: true },
    loadComponent: emBreve,
  },
  {
    path: 'configuracoes',
    title: 'Configurações da saúde',
    loadComponent: () =>
      import('./pages/configuracoes.page').then((m) => m.ConfiguracoesDaSaudePage),
  },
] satisfies Routes;

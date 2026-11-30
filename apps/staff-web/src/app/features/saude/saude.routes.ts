import type { Routes } from '@angular/router';

/**
 * Módulo Saúde: chunk próprio, atrás da flag `saude` (guarda na rota raiz). Shell com quatro abas.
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
    title: 'Saúde',
    loadComponent: () => import('./pages/personal.page').then((m) => m.PersonalPage),
  },
  {
    path: 'configuracoes',
    title: 'Configurações da saúde',
    loadComponent: () =>
      import('./pages/configuracoes.page').then((m) => m.ConfiguracoesDaSaudePage),
  },
] satisfies Routes;

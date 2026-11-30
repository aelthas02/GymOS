import type { Routes } from '@angular/router';

/** Módulo Marketing (T31b): chunk próprio, atrás da flag `marketing` (guarda na rota raiz). */
export default [
  { path: '', pathMatch: 'full', redirectTo: 'publicar' },
  {
    path: 'publicar',
    title: 'Marketing',
    loadComponent: () => import('./pages/publicar.page').then((m) => m.PublicarPage),
  },
  {
    path: 'mensagens',
    title: 'Mensagens de marketing',
    loadComponent: () => import('./pages/mensagens.page').then((m) => m.MensagensPage),
  },
  {
    path: 'grupos',
    title: 'Grupos de WhatsApp',
    loadComponent: () => import('./pages/grupos.page').then((m) => m.GruposPage),
  },
  {
    path: 'resultados',
    title: 'Calendário e resultados',
    loadComponent: () => import('./pages/resultados.page').then((m) => m.ResultadosPage),
  },
  {
    path: 'configuracoes',
    title: 'Configurações do marketing',
    loadComponent: () =>
      import('./pages/configuracoes.page').then((m) => m.ConfiguracoesDoMarketingPage),
  },
] satisfies Routes;

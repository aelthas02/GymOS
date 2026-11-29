import type { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'ao-vivo' },
  {
    path: 'ao-vivo',
    title: 'Acessos ao vivo',
    loadComponent: () => import('./pages/ao-vivo.page').then((m) => m.AoVivoPage),
  },
  {
    path: 'historico',
    title: 'Histórico de frequência',
    loadComponent: () => import('./pages/historico.page').then((m) => m.HistoricoPage),
  },
  {
    path: 'catraca',
    title: 'Catraca e dispositivos',
    loadComponent: () => import('./pages/catraca.page').then((m) => m.CatracaPage),
  },
] satisfies Routes;

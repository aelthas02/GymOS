import type { Routes } from '@angular/router';

/** Módulo Aulas (T28): chunk próprio, atrás da flag `aulas` (guarda na rota raiz). */
export default [
  { path: '', pathMatch: 'full', redirectTo: 'grade' },
  {
    path: 'grade',
    title: 'Aulas',
    loadComponent: () => import('./pages/grade.page').then((m) => m.GradePage),
  },
  {
    path: 'cadastradas',
    title: 'Aulas cadastradas',
    loadComponent: () => import('./pages/cadastradas.page').then((m) => m.CadastradasPage),
  },
  {
    path: 'reservas',
    title: 'Reservas e presença',
    loadComponent: () => import('./pages/reservas.page').then((m) => m.ReservasPage),
  },
  {
    path: 'configuracoes',
    title: 'Configurações das aulas',
    loadComponent: () => import('./pages/regras.page').then((m) => m.RegrasPage),
  },
] satisfies Routes;

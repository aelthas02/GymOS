import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Início',
    data: { titulo: 'Início' },
    loadComponent: () =>
      import('../../core/paginas/em-construcao.page').then((m) => m.EmConstrucaoPage),
  },
] satisfies Routes;

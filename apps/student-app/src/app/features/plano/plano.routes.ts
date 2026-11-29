import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Meu plano',
    data: { titulo: 'Meu plano' },
    loadComponent: () =>
      import('../../core/paginas/em-construcao.page').then((m) => m.EmConstrucaoPage),
  },
] satisfies Routes;

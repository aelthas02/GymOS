import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Treino',
    data: { titulo: 'Treino' },
    loadComponent: () =>
      import('../../core/paginas/em-construcao.page').then((m) => m.EmConstrucaoPage),
  },
] satisfies Routes;

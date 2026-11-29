import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';

/** `/recepcao?aluno=<id>` é o "WhatsApp" das telas de Alunos (T16): abre a conversa do aluno. */
const abrirConversa: CanActivateFn = (rota) => {
  const aluno = rota.queryParamMap.get('aluno');
  return aluno
    ? inject(Router).createUrlTree(['/recepcao', 'falar'], { queryParams: { aluno } })
    : true;
};

export default [
  {
    path: '',
    pathMatch: 'full',
    title: 'Recepção',
    canActivate: [abrirConversa],
    loadComponent: () => import('./pages/recepcao.page').then((m) => m.RecepcaoPage),
  },
  {
    path: 'falar',
    title: 'Falar com aluno',
    loadComponent: () => import('./pages/falar.page').then((m) => m.FalarPage),
  },
] satisfies Routes;

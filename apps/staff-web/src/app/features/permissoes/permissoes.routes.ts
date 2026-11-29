import type { Routes } from '@angular/router';
import { permissionGuard } from '../../core/sessao/guards';

export default [
  {
    path: '',
    title: 'Permissões',
    loadComponent: () => import('./pages/tipos-de-acesso.page').then((m) => m.TiposDeAcessoPage),
  },
  {
    // Só o Administrador: a consulta do log usa `permissoes:ver` (T13b); quem não tem vê "sem permissão".
    path: 'log',
    title: 'Log de atividades',
    canActivate: [permissionGuard('permissoes:ver')],
    loadComponent: () => import('./pages/log.page').then((m) => m.LogPage),
  },
] satisfies Routes;

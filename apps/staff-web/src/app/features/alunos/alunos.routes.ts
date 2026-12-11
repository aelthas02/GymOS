import type { Routes } from '@angular/router';
import { permissionGuard } from '../../core/sessao/guards';

export default [
  {
    path: '',
    title: 'Alunos',
    loadComponent: () => import('./pages/alunos.page').then((m) => m.AlunosPage),
  },
  {
    path: 'novo',
    title: 'Cadastrar aluno',
    canActivate: [permissionGuard('alunos:criar')],
    loadComponent: () => import('./pages/aluno-form.page').then((m) => m.AlunoFormPage),
  },
  {
    path: 'meus',
    title: 'Meus alunos',
    loadComponent: () => import('./pages/meus-alunos.page').then((m) => m.MeusAlunosPage),
  },
  {
    path: 'lote',
    title: 'Alunos em lote',
    loadComponent: () => import('./pages/alunos-lote.page').then((m) => m.AlunosLotePage),
  },
  {
    path: 'importar',
    title: 'Importar alunos',
    canActivate: [permissionGuard('alunos:criar')],
    loadComponent: () => import('./pages/importar.page').then((m) => m.ImportarPage),
  },
  {
    // O T16 aponta para /alunos/:id/ficha; a ficha de treino (T25) vive em ficha-de-treino.
    path: ':id/ficha',
    pathMatch: 'full',
    redirectTo: ':id/ficha-de-treino',
  },
  {
    path: ':id/ficha-de-treino',
    title: 'Ficha de treino',
    canActivate: [permissionGuard('treinos:ver')],
    loadComponent: () =>
      import('../treinos/pages/ficha-do-aluno.page').then((m) => m.FichaDoAlunoPage),
  },
  {
    // Primeira aba da ficha do aluno; Acompanhamento continua sendo o destino dos links antigos.
    path: ':id/linha-do-tempo',
    title: 'Linha do tempo do aluno',
    data: { semReferencia: true },
    loadComponent: () => import('./pages/linha-do-tempo.page').then((m) => m.LinhaDoTempoPage),
  },
  {
    path: ':id/acompanhamento',
    title: 'Acompanhamento do aluno',
    loadComponent: () => import('./pages/acompanhamento.page').then((m) => m.AcompanhamentoPage),
  },
  {
    path: ':id',
    title: 'Editar aluno',
    canActivate: [permissionGuard('alunos:editar')],
    loadComponent: () => import('./pages/aluno-form.page').then((m) => m.AlunoFormPage),
  },
] satisfies Routes;

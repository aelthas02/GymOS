import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { catchError, map, of } from 'rxjs';
import { PERMISSAO_DOS_PRIMEIROS_PASSOS } from '../../core/primeiros-passos';
import { permissionGuard } from '../../core/sessao/guards';
import { destinoDeRetomada, rotaDoPasso } from './utils/passos';

/** `/primeiros-passos` abre no passo salvo no servidor. */
const retomar: CanActivateFn = () => {
  const router = inject(Router);
  return inject(CLIENTE_DA_API)
    .get('/api/primeiros-passos')
    .pipe(
      map((estado) => router.parseUrl(destinoDeRetomada(estado.passoAtual))),
      catchError(() => of(router.parseUrl(rotaDoPasso(1)))),
    );
};

/** Primeiros passos (T17): os cinco passos e "Tudo pronto", fora do shell do painel. */
const PASSOS_DO_ASSISTENTE: Routes = [
  { path: '', pathMatch: 'full', canActivate: [retomar], children: [] },
  {
    path: '1',
    title: 'Primeiros passos: Identidade visual',
    loadComponent: () => import('./pages/passo-identidade.page').then((m) => m.PassoIdentidadePage),
  },
  {
    path: '2',
    title: 'Primeiros passos: Planos',
    loadComponent: () => import('./pages/passo-planos.page').then((m) => m.PassoPlanosPage),
  },
  {
    path: '3',
    title: 'Primeiros passos: Equipe',
    loadComponent: () => import('./pages/passo-equipe.page').then((m) => m.PassoEquipePage),
  },
  {
    path: '4',
    title: 'Primeiros passos: Catraca',
    loadComponent: () => import('./pages/passo-catraca.page').then((m) => m.PassoCatracaPage),
  },
  {
    path: '5',
    title: 'Primeiros passos: Importar alunos',
    loadComponent: () => import('./pages/passo-importacao.page').then((m) => m.PassoImportacaoPage),
  },
  {
    path: 'fim',
    title: 'Tudo pronto',
    loadComponent: () => import('./pages/tudo-pronto.page').then((m) => m.TudoProntoPage),
  },
  { path: '**', redirectTo: '' },
];

// A permissão fica num nível abaixo do authGuard (guardas do mesmo nível rodam juntas, e o perfil
// ainda não teria chegado).
export default [
  {
    path: '',
    canActivate: [permissionGuard(PERMISSAO_DOS_PRIMEIROS_PASSOS)],
    children: PASSOS_DO_ASSISTENTE,
  },
] satisfies Routes;

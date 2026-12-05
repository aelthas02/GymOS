import type { BottomTab } from '@gymos/ui';

/** As 5 abas do app. `modulo`: a aba só existe com o módulo ligado para a academia. */
export const ABAS: readonly (BottomTab & { modulo?: string })[] = [
  { label: 'Início', link: '/inicio', icon: 'inicio', exact: true },
  { label: 'Treino', link: '/treino', icon: 'dumbbell' },
  { label: 'Aulas', link: '/aulas', icon: 'agenda', modulo: 'aulas' },
  { label: 'Loja', link: '/loja', icon: 'sacola', modulo: 'loja' },
  {
    label: 'Mais',
    link: '/mais',
    icon: 'menu',
    tambem: ['/plano', '/desempenho', '/avisos', '/meus-dados', '/ajuda', '/saude', '/personal'],
  },
];

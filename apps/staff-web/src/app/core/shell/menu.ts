import type { NavSection } from '@gymos/ui';

interface ItemDoMenu {
  readonly label: string;
  readonly link: string;
  readonly icon: string;
  /** Módulo cuja permissão `modulo:ver` libera o item; nos extras é também o módulo do plano. */
  readonly modulo: string;
  readonly exact?: boolean;
  /** Aparece para qualquer login (Configurações: a troca da própria senha, E3). */
  readonly paraTodos?: boolean;
}

/** Itens do sistema base, por ordem de importância: o dia a dia primeiro, a gestão por último. */
const BASE: readonly ItemDoMenu[] = [
  { label: 'Início', link: '/inicio', icon: 'home', modulo: 'inicio', exact: true },
  { label: 'Recepção', link: '/recepcao', icon: 'qr', modulo: 'recepcao' },
  { label: 'Alunos', link: '/alunos', icon: 'user', modulo: 'alunos' },
  { label: 'Treinos', link: '/treinos', icon: 'dumbbell', modulo: 'treinos' },
  { label: 'Financeiro', link: '/financeiro', icon: 'bag', modulo: 'financeiro' },
  { label: 'Acesso e frequência', link: '/acesso', icon: 'lock', modulo: 'acesso' },
  { label: 'CRM e vendas', link: '/crm', icon: 'chat', modulo: 'crm' },
  { label: 'Planos', link: '/planos', icon: 'list', modulo: 'planos' },
  { label: 'Relatórios', link: '/relatorios', icon: 'list', modulo: 'relatorios' },
];

/** Gestão da academia, depois dos módulos extras. */
const GESTAO: readonly ItemDoMenu[] = [
  { label: 'Equipe', link: '/equipe', icon: 'user', modulo: 'equipe' },
  { label: 'Permissões', link: '/permissoes', icon: 'lock', modulo: 'permissoes' },
  {
    label: 'Configurações',
    link: '/configuracoes',
    icon: 'edit',
    modulo: 'configuracoes',
    paraTodos: true,
  },
];

const EXTRAS: readonly ItemDoMenu[] = [
  { label: 'Aulas', link: '/aulas', icon: 'calendar', modulo: 'aulas' },
  { label: 'Saúde', link: '/saude', icon: 'info', modulo: 'saude' },
  { label: 'Loja', link: '/loja', icon: 'bag', modulo: 'loja' },
  { label: 'Marketing', link: '/marketing', icon: 'bell', modulo: 'marketing' },
];

const visivel = (pode: (permissao: string) => boolean) => (item: ItemDoMenu) => ({
  ...item,
  visible: item.paraTodos === true || pode(`${item.modulo}:ver`),
});

/**
 * Menu lateral: o item aparece com a permissão `modulo:ver`; os extras, também com o módulo ativo
 * para a academia. "Trocar de academia" (login único) e "Sair" fecham o menu (o protótipo não
 * tem outro lugar para eles).
 */
export function montarMenu(
  pode: (permissao: string) => boolean,
  moduloAtivo: (modulo: string) => boolean,
  temOutrasAcademias = false,
): NavSection[] {
  return [
    { items: BASE.map(visivel(pode)) },
    {
      title: 'Módulos extras',
      items: EXTRAS.map((item) => ({
        ...item,
        visible: moduloAtivo(item.modulo) && pode(`${item.modulo}:ver`),
      })),
    },
    { title: 'Gestão', items: GESTAO.map(visivel(pode)) },
    {
      items: [
        // Login único: só com acesso ao painel em 2+ academias.
        {
          label: 'Trocar de academia',
          link: '/trocar-academia',
          icon: 'home',
          visible: temOutrasAcademias,
        },
        { label: 'Sair', link: '/sair', icon: 'close' },
      ],
    },
  ];
}

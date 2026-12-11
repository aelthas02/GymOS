import { montarMenu } from '../shell/menu';

export type TipoDeItem = 'aluno' | 'tela' | 'acao';

/** Item da paleta de comandos: uma tela, uma ação rápida ou um aluno encontrado pela API. */
export interface ItemDaBusca {
  readonly id: string;
  readonly tipo: TipoDeItem;
  readonly rotulo: string;
  readonly detalhe?: string;
  readonly icone: string;
  /** Rota de destino; ausente nas ações que não navegam (o modo escuro). */
  readonly link?: string;
  readonly consulta?: Readonly<Record<string, string>>;
  /** Outras palavras que acham o item ("cadastrar", "matricular"). */
  readonly sinonimos?: string;
}

interface Regra {
  /** Permissão exigida (`modulo:acao`); sem ela o item não aparece. */
  readonly permissao: string;
  /** Módulo extra que precisa estar ativo no plano da academia. */
  readonly modulo?: string;
}

type ItemComRegra = ItemDaBusca & Regra;

/** Telas internas que não estão no menu, mas que dá para abrir direto. */
const SUBTELAS: readonly ItemComRegra[] = [
  { link: '/alunos/meus', rotulo: 'Meus alunos', permissao: 'alunos:ver', icone: 'user' },
  { link: '/alunos/lote', rotulo: 'Alunos em lote', permissao: 'alunos:editar', icone: 'user' },
  {
    link: '/treinos/modelos',
    rotulo: 'Modelos de treino',
    permissao: 'treinos:ver',
    icone: 'dumbbell',
  },
  {
    link: '/treinos/biblioteca',
    rotulo: 'Biblioteca de exercícios',
    permissao: 'treinos:ver',
    icone: 'dumbbell',
  },
  {
    link: '/acesso/historico',
    rotulo: 'Histórico de frequência',
    permissao: 'acesso:ver',
    icone: 'lock',
  },
  {
    link: '/acesso/catraca',
    rotulo: 'Catraca e dispositivos',
    permissao: 'acesso:ver',
    icone: 'lock',
  },
  {
    link: '/financeiro/receber/notas-fiscais',
    rotulo: 'Notas fiscais',
    permissao: 'financeiro:ver',
    icone: 'bag',
  },
  {
    link: '/financeiro/pagar/despesas',
    rotulo: 'Despesas',
    permissao: 'financeiro:ver',
    icone: 'bag',
    sinonimos: 'contas a pagar aluguel lançamento',
  },
  {
    link: '/permissoes/log',
    rotulo: 'Log de permissões',
    permissao: 'permissoes:ver',
    icone: 'lock',
  },
  {
    link: '/aulas/reservas',
    rotulo: 'Reservas de aulas',
    permissao: 'aulas:ver',
    modulo: 'aulas',
    icone: 'calendar',
  },
  {
    link: '/loja/pedidos',
    rotulo: 'Pedidos da loja',
    permissao: 'loja:ver',
    modulo: 'loja',
    icone: 'bag',
  },
].map((item) => ({ ...item, id: `tela:${item.link}`, tipo: 'tela' as const }));

/** Ações rápidas: só as que já têm rota própria no painel. */
const ACOES: readonly ItemComRegra[] = [
  {
    id: 'acao:novo-aluno',
    rotulo: 'Cadastrar aluno',
    link: '/alunos/novo',
    permissao: 'alunos:criar',
    icone: 'plus',
    sinonimos: 'novo aluno matricular matrícula',
  },
  {
    id: 'acao:importar-alunos',
    rotulo: 'Importar alunos',
    link: '/alunos/importar',
    permissao: 'alunos:criar',
    icone: 'plus',
    sinonimos: 'planilha csv',
  },
  {
    id: 'acao:novo-lead',
    rotulo: 'Cadastrar lead',
    link: '/crm',
    consulta: { novo: '1' },
    permissao: 'crm:criar',
    icone: 'plus',
    sinonimos: 'novo lead contato interessado',
  },
  {
    id: 'acao:falar',
    rotulo: 'Falar com um aluno no WhatsApp',
    link: '/recepcao/falar',
    permissao: 'recepcao:ver',
    icone: 'chat',
    sinonimos: 'mensagem conversa',
  },
  {
    id: 'acao:emitir-nota',
    rotulo: 'Emitir nota fiscal',
    link: '/financeiro/receber/notas-fiscais/emitir',
    permissao: 'financeiro:criar',
    icone: 'bag',
    sinonimos: 'nfse nfe nota',
  },
].map((item) => ({ ...item, tipo: 'acao' as const }));

/** Ação que alterna o tema; não navega. */
export const ACAO_DO_TEMA = 'acao:tema';

/**
 * Telas e ações que o usuário pode abrir: o menu lateral (já filtrado por permissão e módulo) e as
 * subtelas e ações com a permissão de cada uma.
 */
export function montarCatalogo(
  pode: (permissao: string) => boolean,
  moduloAtivo: (modulo: string) => boolean,
): { telas: ItemDaBusca[]; acoes: ItemDaBusca[] } {
  const liberado = (item: ItemComRegra) =>
    pode(item.permissao) && (item.modulo === undefined || moduloAtivo(item.modulo));

  const doMenu = montarMenu(pode, moduloAtivo)
    .flatMap((secao) => secao.items)
    .filter((item) => item.visible !== false && item.link !== '/sair')
    .map((item): ItemDaBusca => ({
      id: `tela:${item.link}`,
      tipo: 'tela',
      rotulo: item.label,
      icone: item.icon,
      link: item.link,
    }));

  return {
    telas: [...doMenu, ...SUBTELAS.filter(liberado)],
    acoes: [
      ...ACOES.filter(liberado),
      {
        id: ACAO_DO_TEMA,
        tipo: 'acao',
        rotulo: 'Alternar modo escuro',
        icone: 'lua',
        sinonimos: 'tema claro escuro dark',
      },
    ],
  };
}

/** Texto sem acento e em minúsculas, para comparar "relatorios" com "Relatórios". */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/** Todas as palavras do termo aparecem no rótulo, no detalhe ou nos sinônimos. */
export function combina(item: ItemDaBusca, termo: string): boolean {
  const alvo = normalizar(`${item.rotulo} ${item.detalhe ?? ''} ${item.sinonimos ?? ''}`);
  return normalizar(termo)
    .split(/\s+/)
    .every((palavra) => alvo.includes(palavra));
}

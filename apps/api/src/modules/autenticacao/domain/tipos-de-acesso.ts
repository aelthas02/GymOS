import {
  ACOES,
  CATALOGO_DE_MODULOS,
  ehPermissao,
  moduloDa,
  type Permissao,
  TODAS_AS_PERMISSOES,
  todasAsAcoes,
} from './permissoes';

export type ChaveDoTipoPadrao =
  'administrador' | 'gerente' | 'recepcao' | 'professor' | 'nutricionista' | 'sem-acesso';

export interface TipoDeAcesso {
  id: string;
  /** Só os tipos padrão têm chave; os criados pela academia, não. */
  chave: string | null;
  nome: string;
  permissoes: readonly Permissao[];
}

export interface TipoPadrao {
  chave: ChaveDoTipoPadrao;
  nome: string;
  permissoes: readonly Permissao[];
}

const VER_E_ALTERAR = ['ver', 'criar', 'editar'] as const;
const verEAlterar = (...modulos: string[]): Permissao[] =>
  modulos.flatMap((modulo) => VER_E_ALTERAR.map((acao): Permissao => `${modulo}:${acao}`));
const ver = (...modulos: string[]): Permissao[] =>
  modulos.map((modulo): Permissao => `${modulo}:ver`);

/**
 * O que todo login da equipe faz em Configurações: ver a página e trocar a própria senha. É também com
 * o que nasce um tipo criado pela academia.
 */
export const BASE_DA_EQUIPE: readonly Permissao[] = [
  'inicio:ver',
  'configuracoes:ver',
  'configuracoes.senha:ver',
  'configuracoes.senha:editar',
];

/**
 * Tipos padrão da tela Permissões. O Gerente faz tudo menos Permissões (só administrador) e, em
 * Configurações, mexe na identidade visual, na catraca, na tolerância de atraso, no link de demonstração e na própria senha.
 */
export const TIPOS_PADRAO: readonly TipoPadrao[] = [
  { chave: 'administrador', nome: 'Administrador', permissoes: TODAS_AS_PERMISSOES },
  {
    chave: 'gerente',
    nome: 'Gerente',
    permissoes: [
      ...BASE_DA_EQUIPE,
      ...todasAsAcoes(
        'recepcao',
        'alunos',
        'planos',
        'financeiro',
        'crm',
        'acesso',
        'treinos',
        'relatorios',
        'equipe',
        'aulas',
        'marketing',
        'loja',
        'saude',
      ),
      'saude:avaliacoes:ver',
      ...ver('configuracoes.identidade', 'configuracoes.catraca', 'configuracoes.contratos'),
      'configuracoes.identidade:editar',
      'configuracoes.catraca:editar',
      'configuracoes.contratos:editar',
      'configuracoes.demo:ver',
      'configuracoes.demo:editar',
    ],
  },
  {
    chave: 'recepcao',
    nome: 'Recepção',
    permissoes: [
      ...BASE_DA_EQUIPE,
      ...verEAlterar('recepcao', 'alunos', 'crm', 'aulas'),
      ...ver('planos', 'financeiro', 'acesso', 'treinos', 'loja'),
      'financeiro:criar',
      'acesso:criar',
      'loja:criar',
    ],
  },
  {
    chave: 'professor',
    nome: 'Professor',
    permissoes: [
      ...BASE_DA_EQUIPE,
      ...ver('alunos', 'acesso', 'saude', 'saude:avaliacoes'),
      ...todasAsAcoes('treinos'),
      ...verEAlterar('aulas'),
    ],
  },
  {
    chave: 'nutricionista',
    nome: 'Nutricionista',
    permissoes: [...BASE_DA_EQUIPE, ...ver('alunos', 'saude:avaliacoes'), ...todasAsAcoes('saude')],
  },
  { chave: 'sem-acesso', nome: 'Sem acesso', permissoes: [] },
];

/** Permissões que valem para o tipo: o Administrador tem sempre todas, até as de módulos novos. */
export function permissoesEfetivas(tipo: Pick<TipoDeAcesso, 'chave' | 'permissoes'>): Permissao[] {
  return [...(tipo.chave === 'administrador' ? TODAS_AS_PERMISSOES : tipo.permissoes)];
}

export function temPermissao(
  tipo: Pick<TipoDeAcesso, 'chave' | 'permissoes'>,
  permissao: Permissao,
): boolean {
  return permissoesEfetivas(tipo).includes(permissao);
}

type Acesso = Pick<TipoDeAcesso, 'chave' | 'permissoes'>;

export const ehAdministrador = (tipo: Pick<TipoDeAcesso, 'chave'>): boolean =>
  tipo.chave === 'administrador';

/** Ninguém concede o que não tem: a primeira das `permissoes` que falta ao autor, ou nulo. */
export function permissaoQueFalta(
  autor: Acesso,
  permissoes: readonly Permissao[],
): Permissao | null {
  return permissoes.find((permissao) => !temPermissao(autor, permissao)) ?? null;
}

/**
 * Para atribuir um tipo a alguém, as permissões dele têm de caber nas do autor, e o Administrador só
 * é atribuído por um Administrador. Devolve a permissão que impede, ou nulo quando pode.
 */
export function permissaoQueImpedeAtribuir(autor: Acesso, tipo: Acesso): Permissao | null {
  if (ehAdministrador(tipo) && !ehAdministrador(autor)) {
    // Só o Administrador tem Permissões: é o que a tentativa negada registra.
    return 'permissoes:editar';
  }
  return permissaoQueFalta(autor, permissoesEfetivas(tipo));
}

/** "Sem acesso" não entra no painel. */
export function podeEntrarNoPainel(tipo: Pick<TipoDeAcesso, 'chave'>): boolean {
  return tipo.chave !== 'sem-acesso';
}

/** O Administrador tem sempre tudo, e "Sem acesso" não entra no painel: nenhum dos dois se edita. */
export function ehSomenteLeitura(tipo: Pick<TipoDeAcesso, 'chave'>): boolean {
  return tipo.chave === 'administrador' || tipo.chave === 'sem-acesso';
}

export class PermissoesInvalidasError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'PermissoesInvalidasError';
  }
}

/**
 * Confere as permissões de um tipo editável: só as do catálogo, nunca as do módulo Permissões (só o
 * administrador) e nenhuma ação sem o "Ver" do mesmo módulo. Devolve a lista sem repetições.
 */
export function validarPermissoesDoTipo(permissoes: readonly string[]): Permissao[] {
  const unicas = [...new Set(permissoes)];
  const validas = unicas.filter(ehPermissao);
  if (validas.length !== unicas.length) {
    const desconhecida = unicas.find((permissao) => !ehPermissao(permissao)) ?? '';
    throw new PermissoesInvalidasError(`Permissão inexistente: ${desconhecida.slice(0, 80)}.`);
  }
  if (validas.some((permissao) => moduloDa(permissao) === 'permissoes')) {
    throw new PermissoesInvalidasError('Só o administrador tem acesso a Permissões.');
  }
  const semVer = validas.find((permissao) => !validas.includes(`${moduloDa(permissao)}:ver`));
  if (semVer) {
    throw new PermissoesInvalidasError(`${semVer} exige ${moduloDa(semVer)}:ver.`);
  }
  return validas;
}

const NOMES_DOS_MODULOS = new Map(CATALOGO_DE_MODULOS.map((modulo) => [modulo.chave, modulo.nome]));

/** "Alunos (excluir), Planos (ver, criar)", na ordem do catálogo. */
function porModulo(permissoes: readonly Permissao[]): string {
  return CATALOGO_DE_MODULOS.flatMap((modulo) => {
    const acoes = ACOES.filter((acao) => permissoes.includes(`${modulo.chave}:${acao}`));
    return acoes.length > 0
      ? [`${NOMES_DOS_MODULOS.get(modulo.chave) ?? modulo.chave} (${acoes.join(', ')})`]
      : [];
  }).join(', ');
}

/** Detalhe do log "Alterou permissão": o que foi marcado e desmarcado. Vazio quando nada mudou. */
export function descreverMudanca(
  antes: readonly Permissao[],
  depois: readonly Permissao[],
): string {
  const desmarcadas = antes.filter((permissao) => !depois.includes(permissao));
  const marcadas = depois.filter((permissao) => !antes.includes(permissao));
  return [
    desmarcadas.length > 0 ? `desmarcou ${porModulo(desmarcadas)}` : '',
    marcadas.length > 0 ? `marcou ${porModulo(marcadas)}` : '',
  ]
    .filter(Boolean)
    .join('; ');
}

import type { BadgeVariant, PermissionAction, PermissionChange, PermissionRow } from '@gymos/ui';

const ACOES: readonly PermissionAction[] = ['ver', 'criar', 'editar', 'excluir'];

interface ModuloDaMatriz {
  readonly id: string;
  readonly label: string;
  readonly nota?: { readonly text: string; readonly variant: BadgeVariant };
}

/** Linhas de `Permissoes.html`: os módulos do menu, na ordem da tela. Os extras não entram na matriz. */
const MODULOS: readonly ModuloDaMatriz[] = [
  { id: 'inicio', label: 'Início' },
  { id: 'recepcao', label: 'Recepção' },
  { id: 'alunos', label: 'Alunos' },
  { id: 'planos', label: 'Planos' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'crm', label: 'CRM e vendas' },
  { id: 'acesso', label: 'Acesso e frequência' },
  { id: 'treinos', label: 'Treinos' },
  { id: 'relatorios', label: 'Relatórios' },
  { id: 'equipe', label: 'Equipe' },
  { id: 'permissoes', label: 'Permissões', nota: { text: 'Só administrador', variant: 'off' } },
  { id: 'configuracoes', label: 'Configurações', nota: { text: 'Parcial', variant: 'soon' } },
];

/** Linhas que o usuário não altera: só o administrador mexe em Permissões e Configurações vem das seções. */
const SOMENTE_LEITURA = new Set(['permissoes', 'configuracoes']);

/** Seções de Configurações, na ordem em que o texto da tela as lista. */
const SECOES_DE_CONFIGURACOES: readonly { readonly chave: string; readonly texto: string }[] = [
  { chave: 'configuracoes.identidade', texto: 'identidade visual' },
  { chave: 'configuracoes.redes-sociais', texto: 'redes sociais e WhatsApp' },
  { chave: 'configuracoes.alertas', texto: 'alertas de frequência' },
  { chave: 'configuracoes.fiscal', texto: 'dados fiscais e notas' },
  { chave: 'configuracoes.catraca', texto: 'catraca' },
  { chave: 'configuracoes.contratos', texto: 'tolerância de atraso' },
  { chave: 'configuracoes.demo', texto: 'link de demonstração' },
  { chave: 'configuracoes.senha', texto: 'alterar a própria senha' },
];

/** A linha "Configurações" soma a página e as suas seções (`configuracoes` e `configuracoes.*`). */
const pertenceAoModulo = (permissao: string, modulo: string): boolean => {
  const separador = permissao.lastIndexOf(':');
  const chave = permissao.slice(0, separador);
  return modulo === 'configuracoes'
    ? chave === modulo || chave.startsWith(`${modulo}.`)
    : chave === modulo;
};

/** Linhas da matriz para as permissões do tipo escolhido. `somenteLeitura` trava a matriz inteira. */
export function linhasDaMatriz(
  permissoes: readonly string[],
  somenteLeitura: boolean,
): PermissionRow[] {
  return MODULOS.map((modulo) => ({
    id: modulo.id,
    label: modulo.label,
    granted: ACOES.filter((acao) =>
      permissoes.some(
        (permissao) => permissao.endsWith(`:${acao}`) && pertenceAoModulo(permissao, modulo.id),
      ),
    ),
    ...(somenteLeitura || SOMENTE_LEITURA.has(modulo.id) ? { readOnly: true } : {}),
    ...(modulo.nota ? { note: modulo.nota } : {}),
  }));
}

/** Aplica a mudança de uma linha: troca só as permissões daquele módulo e preserva o resto. */
export function aplicarMudanca(permissoes: readonly string[], mudanca: PermissionChange): string[] {
  const restantes = permissoes.filter((permissao) => !pertenceAoModulo(permissao, mudanca.id));
  return [...restantes, ...mudanca.granted.map((acao) => `${mudanca.id}:${acao}`)];
}

/** Mesmas permissões, ignorando a ordem. */
export function mesmasPermissoes(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && new Set([...a, ...b]).size === a.length;
}

/** "o Gerente", "a Recepção"; tipo criado pela academia vira "o tipo Instrutor". */
export function comArtigo(nome: string, chave: string | null): string {
  switch (chave) {
    case 'recepcao':
      return `a ${nome}`;
    case 'administrador':
    case 'gerente':
    case 'professor':
    case 'nutricionista':
      return `o ${nome}`;
    default:
      return `o tipo ${nome}`;
  }
}

/** O que o tipo faz em Configurações: "identidade visual, catraca e alterar a própria senha". */
export function textoDeConfiguracoes(permissoes: readonly string[]): string {
  const textos = SECOES_DE_CONFIGURACOES.filter((secao) =>
    permissoes.includes(`${secao.chave}:editar`),
  ).map((secao) => secao.texto);
  if (textos.length === 0) {
    return 'nada além de ver a página';
  }
  return textos.length === 1
    ? (textos[0] ?? '')
    : `${textos.slice(0, -1).join(', ')} e ${textos.at(-1)}`;
}

/** "1 funcionário", "7 funcionários". */
export function textoDeFuncionarios(quantidade: number): string {
  return quantidade === 1 ? '1 funcionário' : `${quantidade} funcionários`;
}

/** Módulos do filtro "Módulo" do log: os do menu e os extras (chave do catálogo → nome). */
export const MODULOS_DO_LOG: readonly { readonly value: string; readonly label: string }[] = [
  ...MODULOS.map((modulo) => ({ value: modulo.id, label: modulo.label })),
  { value: 'aulas', label: 'Aulas' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'loja', label: 'Loja' },
  { value: 'saude', label: 'Saúde' },
];

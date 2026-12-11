import { CATALOGO_DE_MODULOS } from '../../autenticacao/domain/permissoes';

// Log de atividades (T13b): catálogo de ações e módulos com os textos de Log.html, regras de
// retenção e cursor. A chave da ação é o que fica no banco; o texto vem do código.

export interface AcaoDaAuditoria {
  texto: string;
  /** Módulo do menu a que a ação pertence (chave do catálogo do T12). */
  modulo: string;
  /** Aparece com a etiqueta "Sensível" e vem primeiro em "sensíveis em destaque". */
  sensivel: boolean;
}

export const ACOES_DA_AUDITORIA = {
  'alterou-valor': { texto: 'Alterou valor', modulo: 'planos', sensivel: true },
  'alterou-permissao': { texto: 'Alterou permissão', modulo: 'permissoes', sensivel: true },
  'criou-tipo-de-acesso': { texto: 'Criou tipo de acesso', modulo: 'permissoes', sensivel: true },
  'cadastrou-aluno': { texto: 'Cadastrou aluno', modulo: 'alunos', sensivel: false },
  'enviou-cobranca-em-lote': {
    texto: 'Enviou cobrança em lote',
    modulo: 'alunos',
    sensivel: false,
  },
  'registrou-pagamento': { texto: 'Registrou pagamento', modulo: 'financeiro', sensivel: false },
  'estornou-pagamento': { texto: 'Estornou pagamento', modulo: 'financeiro', sensivel: true },
  'combinou-nova-data': { texto: 'Combinou nova data', modulo: 'financeiro', sensivel: false },
  'exportou-os-proprios-dados': {
    texto: 'Exportou os próprios dados',
    modulo: 'alunos',
    sensivel: true,
  },
  'pediu-exclusao-de-dados': {
    texto: 'Pediu a exclusão dos dados',
    modulo: 'alunos',
    sensivel: true,
  },
  'trocou-forma-de-pagamento': {
    texto: 'Trocou forma de pagamento',
    modulo: 'financeiro',
    sensivel: false,
  },
  'alterou-configuracao-financeira': {
    texto: 'Alterou configuração financeira',
    modulo: 'configuracoes',
    sensivel: true,
  },
  'editou-ficha-de-treino': { texto: 'Editou ficha de treino', modulo: 'treinos', sensivel: false },
  'concluiu-primeiros-passos': {
    texto: 'Concluiu os primeiros passos',
    modulo: 'configuracoes',
    sensivel: false,
  },
  'excluiu-aluno': { texto: 'Excluiu aluno', modulo: 'alunos', sensivel: true },
  'trocou-cor-do-app': { texto: 'Trocou a cor do app', modulo: 'configuracoes', sensivel: false },
  'cadastrou-funcionario': { texto: 'Cadastrou funcionário', modulo: 'equipe', sensivel: false },
  'editou-funcionario': { texto: 'Editou funcionário', modulo: 'equipe', sensivel: false },
  'alterou-custo-de-funcionario': {
    texto: 'Alterou custo de funcionário',
    modulo: 'equipe',
    sensivel: true,
  },
  'alterou-acesso-de-funcionario': {
    texto: 'Alterou acesso de funcionário',
    modulo: 'equipe',
    sensivel: true,
  },
  'excluiu-funcionario': { texto: 'Excluiu funcionário', modulo: 'equipe', sensivel: true },
  'enviou-comunicado': { texto: 'Enviou comunicado', modulo: 'alunos', sensivel: false },
  'definiu-meta-do-aluno': { texto: 'Definiu meta do aluno', modulo: 'alunos', sensivel: false },
  'gerou-pdf-do-acompanhamento': {
    texto: 'Gerou PDF do acompanhamento',
    modulo: 'alunos',
    sensivel: true,
  },
  'enviou-pdf-do-acompanhamento': {
    texto: 'Enviou PDF do acompanhamento',
    modulo: 'alunos',
    sensivel: false,
  },
  'conectou-integracao': { texto: 'Conectou integração', modulo: 'configuracoes', sensivel: true },
  'desconectou-integracao': {
    texto: 'Desconectou integração',
    modulo: 'configuracoes',
    sensivel: true,
  },
  'liberou-acesso-manual': { texto: 'Liberou acesso manual', modulo: 'acesso', sensivel: true },
  'enviou-mensagem-de-frequencia': {
    texto: 'Enviou WhatsApp a aluno afastado',
    modulo: 'acesso',
    sensivel: false,
  },
  'alterou-capacidade-da-academia': {
    texto: 'Alterou capacidade da academia',
    modulo: 'configuracoes',
    sensivel: false,
  },
  'cadastrou-aula': { texto: 'Cadastrou aula', modulo: 'aulas', sensivel: false },
  'editou-aula': { texto: 'Editou aula', modulo: 'aulas', sensivel: false },
  'excluiu-aula': { texto: 'Excluiu aula', modulo: 'aulas', sensivel: true },
  'reservou-aula-para-aluno': {
    texto: 'Reservou aula para aluno',
    modulo: 'aulas',
    sensivel: false,
  },
  'marcou-presenca-em-aula': {
    texto: 'Marcou presença em aula',
    modulo: 'aulas',
    sensivel: false,
  },
  'alterou-regras-das-aulas': {
    texto: 'Alterou regras das aulas',
    modulo: 'aulas',
    sensivel: false,
  },
  'cadastrou-produto': { texto: 'Cadastrou produto', modulo: 'loja', sensivel: false },
  'editou-produto': { texto: 'Editou produto', modulo: 'loja', sensivel: false },
  'cadastrou-categoria-da-loja': {
    texto: 'Cadastrou categoria',
    modulo: 'loja',
    sensivel: false,
  },
  'editou-categoria-da-loja': { texto: 'Editou categoria', modulo: 'loja', sensivel: false },
  'excluiu-categoria-da-loja': { texto: 'Excluiu categoria', modulo: 'loja', sensivel: true },
  'entregou-pedido': { texto: 'Entregou pedido', modulo: 'loja', sensivel: false },
  'cancelou-pedido': { texto: 'Cancelou pedido', modulo: 'loja', sensivel: true },
  'alterou-regras-da-loja': { texto: 'Alterou regras da loja', modulo: 'loja', sensivel: false },
  'alterou-cores-das-categorias': {
    texto: 'Alterou as cores das categorias',
    modulo: 'loja',
    sensivel: false,
  },
  'registrou-check-in': { texto: 'Registrou check-in', modulo: 'acesso', sensivel: false },
  'enviou-mensagem-ao-aluno': {
    texto: 'Enviou mensagem a aluno',
    modulo: 'recepcao',
    sensivel: false,
  },
  'alterou-regras-de-acesso': {
    texto: 'Alterou regras de acesso',
    modulo: 'configuracoes',
    sensivel: true,
  },
  'alterou-alertas-de-frequencia': {
    texto: 'Alterou alertas de frequência',
    modulo: 'configuracoes',
    sensivel: false,
  },
  'gerou-codigo-de-pareamento': {
    texto: 'Gerou código de pareamento',
    modulo: 'configuracoes',
    sensivel: false,
  },
  'revogou-agente-da-catraca': {
    texto: 'Revogou agente da catraca',
    modulo: 'configuracoes',
    sensivel: true,
  },
  'alterou-dispositivo': { texto: 'Alterou dispositivo', modulo: 'configuracoes', sensivel: false },
  'cadastrou-biometria': { texto: 'Cadastrou biometria', modulo: 'acesso', sensivel: true },
  'emitiu-nota-fiscal': { texto: 'Emitiu nota fiscal', modulo: 'financeiro', sensivel: false },
  'registrou-lancamento': {
    texto: 'Registrou lançamento',
    modulo: 'financeiro',
    sensivel: false,
  },
  'corrigiu-nota-fiscal': { texto: 'Corrigiu nota fiscal', modulo: 'financeiro', sensivel: false },
  'cancelou-nota-fiscal': { texto: 'Cancelou nota fiscal', modulo: 'financeiro', sensivel: true },
  'alterou-dados-fiscais': {
    texto: 'Alterou dados fiscais',
    modulo: 'configuracoes',
    sensivel: true,
  },
  'registrou-avaliacao-fisica': {
    texto: 'Registrou avaliação física',
    modulo: 'saude',
    sensivel: false,
  },
  'alterou-regras-de-saude': { texto: 'Alterou regras da Saúde', modulo: 'saude', sensivel: false },
  'agendou-sessao': { texto: 'Agendou sessão', modulo: 'saude', sensivel: false },
  'alterou-sessao': { texto: 'Alterou sessão', modulo: 'saude', sensivel: false },
  'remarcou-sessao': { texto: 'Remarcou sessão', modulo: 'saude', sensivel: false },
  'vendeu-pacote': { texto: 'Vendeu pacote de sessões', modulo: 'saude', sensivel: false },
  'recebeu-pacote-no-balcao': {
    texto: 'Recebeu pacote no balcão',
    modulo: 'saude',
    sensivel: false,
  },
  'cancelou-venda-de-pacote': {
    texto: 'Cancelou venda de pacote',
    modulo: 'saude',
    sensivel: false,
  },
  'agendou-consulta': { texto: 'Agendou consulta', modulo: 'saude', sensivel: false },
  'alterou-consulta': { texto: 'Alterou consulta', modulo: 'saude', sensivel: false },
  'criou-plano-alimentar': { texto: 'Criou plano alimentar', modulo: 'saude', sensivel: false },
  'alterou-plano-alimentar': {
    texto: 'Alterou plano alimentar',
    modulo: 'saude',
    sensivel: false,
  },
  'criou-publicacao': { texto: 'Criou publicação', modulo: 'marketing', sensivel: false },
  'editou-publicacao': { texto: 'Editou publicação', modulo: 'marketing', sensivel: false },
  'excluiu-publicacao': { texto: 'Excluiu publicação', modulo: 'marketing', sensivel: true },
  'pediu-aprovacao-de-publicacao': {
    texto: 'Pediu aprovação de publicação',
    modulo: 'marketing',
    sensivel: false,
  },
  'pediu-publicacao': { texto: 'Publicou ou agendou', modulo: 'marketing', sensivel: false },
  'aprovou-publicacao': { texto: 'Aprovou publicação', modulo: 'marketing', sensivel: false },
  'recusou-publicacao': { texto: 'Recusou publicação', modulo: 'marketing', sensivel: false },
  'criou-modelo-de-mensagem': {
    texto: 'Criou modelo de mensagem',
    modulo: 'marketing',
    sensivel: false,
  },
  'editou-modelo-de-mensagem': {
    texto: 'Editou modelo de mensagem',
    modulo: 'marketing',
    sensivel: false,
  },
  'excluiu-modelo-de-mensagem': {
    texto: 'Excluiu modelo de mensagem',
    modulo: 'marketing',
    sensivel: true,
  },
  'criou-campanha': { texto: 'Criou envio em massa', modulo: 'marketing', sensivel: false },
  'cancelou-campanha': { texto: 'Cancelou envio em massa', modulo: 'marketing', sensivel: false },
  'criou-grupo-de-marketing': { texto: 'Criou grupo', modulo: 'marketing', sensivel: false },
  'editou-grupo-de-marketing': { texto: 'Editou grupo', modulo: 'marketing', sensivel: false },
  'excluiu-grupo-de-marketing': { texto: 'Excluiu grupo', modulo: 'marketing', sensivel: true },
  'alterou-regras-do-marketing': {
    texto: 'Alterou regras do marketing',
    modulo: 'marketing',
    sensivel: false,
  },
  'cadastrou-lead': { texto: 'Cadastrou lead', modulo: 'crm', sensivel: false },
  'respondeu-lead': { texto: 'Respondeu lead', modulo: 'crm', sensivel: false },
  'encerrou-lead': { texto: 'Marcou lead como perdido', modulo: 'crm', sensivel: false },
  'salvou-relatorio': { texto: 'Salvou relatório', modulo: 'relatorios', sensivel: false },
  'excluiu-relatorio-salvo': {
    texto: 'Excluiu relatório salvo',
    modulo: 'relatorios',
    sensivel: false,
  },
  'exportou-relatorio': { texto: 'Exportou relatório', modulo: 'relatorios', sensivel: true },
  // Links da academia demo (D2): gerar e revogar (pela operação ou, no D5, pelo painel) e cada uso.
  'gerou-link-de-demonstracao': {
    texto: 'Gerou link de demonstração',
    modulo: 'configuracoes',
    sensivel: true,
  },
  'usou-link-de-demonstracao': {
    texto: 'Entrou pelo link de demonstração',
    modulo: 'configuracoes',
    sensivel: false,
  },
  'revogou-link-de-demonstracao': {
    texto: 'Revogou link de demonstração',
    modulo: 'configuracoes',
    sensivel: true,
  },
  // Login único sem subdomínio: a entrada numa academia pelo login (ou pela escolha) e a troca de
  // academia com a sessão aberta (registrada na academia de origem e na de destino).
  'entrou-na-academia': {
    texto: 'Entrou pelo login único',
    modulo: 'permissoes',
    sensivel: false,
  },
  'trocou-de-academia': { texto: 'Trocou de academia', modulo: 'permissoes', sensivel: true },
  // Troca da própria senha (E3), no painel ou no app; vale só para o login desta academia.
  'trocou-a-propria-senha': {
    texto: 'Trocou a própria senha',
    modulo: 'permissoes',
    sensivel: true,
  },
  /** O 403 do guard (gancho aoNegarPermissao do T12); o módulo é o da permissão negada. */
  'tentativa-negada': { texto: 'Tentativa negada', modulo: 'permissoes', sensivel: true },
} as const satisfies Record<string, AcaoDaAuditoria>;

export type ChaveDaAcao = keyof typeof ACOES_DA_AUDITORIA;

export const ETIQUETA_SENSIVEL = 'Sensível';

const MODULOS = new Map(CATALOGO_DE_MODULOS.map((modulo) => [modulo.chave, modulo.nome]));

const acaoDoCatalogo = (chave: string): AcaoDaAuditoria | undefined =>
  (ACOES_DA_AUDITORIA as Record<string, AcaoDaAuditoria | undefined>)[chave];

/** Módulo do menu de uma permissão: `configuracoes.*` e `saude:avaliacoes` contam no módulo. */
export function moduloDaAuditoria(permissao: string): string {
  const modulo = permissao.slice(0, permissao.lastIndexOf(':'));
  return modulo.split(/[.:]/)[0] ?? modulo;
}

/** Chave desconhecida (ação ou módulo removido do código) volta como está, sem quebrar a lista. */
export function textoDoModulo(chave: string): string {
  return MODULOS.get(chave) ?? chave;
}

export function textoDaAcao(chave: string): string {
  return acaoDoCatalogo(chave)?.texto ?? chave;
}

export interface AutorDaAtividade {
  /** Usuário da equipe; `null` para o sistema. */
  id: string | null;
  nome: string;
}

export interface NovaAtividade {
  quem: AutorDaAtividade;
  /** Nome do tipo de acesso no momento da ação, por exemplo "Gerente". */
  papel: string;
  acao: ChaveDaAcao;
  /** Padrão: o módulo da ação no catálogo. */
  modulo?: string;
  detalhe: string;
  /** Padrão: a sensibilidade da ação no catálogo; o caso de uso pode marcar uma ação comum. */
  sensivel?: boolean;
}

export type AtividadeResolvida = Required<NovaAtividade>;

export class AtividadeInvalidaError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'AtividadeInvalidaError';
  }
}

/** Aplica os padrões do catálogo e recusa o que não existe nele. */
export function resolverAtividade(nova: NovaAtividade): AtividadeResolvida {
  const acao = acaoDoCatalogo(nova.acao);
  if (!acao) {
    throw new AtividadeInvalidaError(`Ação de auditoria desconhecida: ${nova.acao}.`);
  }
  const modulo = nova.modulo ?? acao.modulo;
  if (!MODULOS.has(modulo)) {
    throw new AtividadeInvalidaError(`Módulo de auditoria desconhecido: ${modulo}.`);
  }
  if (nova.detalhe.trim() === '') {
    throw new AtividadeInvalidaError('A atividade precisa de detalhe.');
  }
  return { ...nova, modulo, sensivel: nova.sensivel ?? acao.sensivel };
}

export const MESES_DE_RETENCAO = 12;

/**
 * Registros com `ocorridoEm` anterior a este instante saem; o que tem exatamente 12 meses fica.
 * 29 de fevereiro volta para 28, em vez de escorregar para 1º de março.
 */
export function limiteDaRetencao(agora: Date): Date {
  const limite = new Date(agora);
  const dia = limite.getUTCDate();
  limite.setUTCDate(1);
  limite.setUTCMonth(limite.getUTCMonth() - MESES_DE_RETENCAO);
  const ultimoDia = new Date(
    Date.UTC(limite.getUTCFullYear(), limite.getUTCMonth() + 1, 0),
  ).getUTCDate();
  limite.setUTCDate(Math.min(dia, ultimoDia));
  return limite;
}

/** Posição de um registro na ordem da listagem; a `ordem` desempata o mesmo milissegundo. */
export interface PosicaoNaLista {
  sensivel: boolean;
  ocorridoEm: Date;
  ordem: bigint;
}

export class CursorInvalidoError extends Error {
  constructor() {
    super('Cursor inválido.');
    this.name = 'CursorInvalidoError';
  }
}

export function codificarCursor(posicao: PosicaoNaLista): string {
  return Buffer.from(
    JSON.stringify([posicao.sensivel, posicao.ocorridoEm.getTime(), posicao.ordem.toString()]),
  ).toString('base64url');
}

export function decodificarCursor(cursor: string): PosicaoNaLista {
  try {
    const [sensivel, instante, ordem] = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf-8'),
    ) as unknown[];
    if (
      typeof sensivel !== 'boolean' ||
      typeof instante !== 'number' ||
      !Number.isSafeInteger(instante) ||
      typeof ordem !== 'string' ||
      !/^\d+$/.test(ordem)
    ) {
      throw new CursorInvalidoError();
    }
    return { sensivel, ocorridoEm: new Date(instante), ordem: BigInt(ordem) };
  } catch {
    throw new CursorInvalidoError();
  }
}

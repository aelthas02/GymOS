// Grupos de WhatsApp (MktGrupos.html, T31a). A API oficial não cria grupos: o GymOS guarda o grupo e
// os membros, convida quem aceitou marketing e manda o aviso como mensagem individual. TypeScript puro.
import { DadosDoMarketingInvalidosError } from './erros';

export const TIPOS_DE_GRUPO = ['aviso_geral', 'aula', 'equipe'] as const;
export type TipoDeGrupo = (typeof TIPOS_DE_GRUPO)[number];

/** "Adicionar alunos por". */
export const ORIGENS_DO_GRUPO = ['manual', 'plano', 'aula'] as const;
export type OrigemDoGrupo = (typeof ORIGENS_DO_GRUPO)[number];

export const SITUACOES_DO_MEMBRO = ['convidado', 'membro', 'removido'] as const;
export type SituacaoDoMembro = (typeof SITUACOES_DO_MEMBRO)[number];

export const LIMITE_DE_MEMBROS = 256;
/** A partir de 90% do limite, "Quase cheio". */
export const MEMBROS_DE_QUASE_CHEIO = 231;

export const SITUACOES_DO_GRUPO = ['ativo', 'quase_cheio', 'cheio'] as const;
export type SituacaoDoGrupo = (typeof SITUACOES_DO_GRUPO)[number];

export function situacaoDoGrupo(membros: number): SituacaoDoGrupo {
  if (membros >= LIMITE_DE_MEMBROS) {
    return 'cheio';
  }
  return membros >= MEMBROS_DE_QUASE_CHEIO ? 'quase_cheio' : 'ativo';
}

export const vagasDoGrupo = (membros: number): number => Math.max(0, LIMITE_DE_MEMBROS - membros);

export interface DadosDoGrupo {
  nome: string;
  tipo: TipoDeGrupo;
  origem: OrigemDoGrupo;
  /** Id do plano ou da aula. */
  origemId: string | null;
  convidarNovos: boolean;
  soAdministradores: boolean;
}

export interface Grupo extends DadosDoGrupo {
  id: string;
  ultimaMensagemEm: Date | null;
  sincronizadoEm: Date | null;
  criadoEm: Date;
}

export function validarGrupo(dados: DadosDoGrupo): DadosDoGrupo {
  // O nome entra no convite, que é um modelo de mensagem: chaves quebrariam as variáveis.
  const nome = dados.nome.trim().replace(/[{}]/g, '');
  if (nome === '' || nome.length > 60) {
    throw new DadosDoMarketingInvalidosError('O nome do grupo tem de 1 a 60 caracteres.');
  }
  if (!TIPOS_DE_GRUPO.includes(dados.tipo) || !ORIGENS_DO_GRUPO.includes(dados.origem)) {
    throw new DadosDoMarketingInvalidosError('Tipo de grupo inválido.');
  }
  if (dados.tipo === 'equipe' && dados.origem !== 'manual') {
    throw new DadosDoMarketingInvalidosError('O grupo da equipe não recebe alunos.');
  }
  if (dados.origem !== 'manual' && !dados.origemId) {
    throw new DadosDoMarketingInvalidosError(
      dados.origem === 'plano' ? 'Escolha o plano.' : 'Escolha a aula ou turma.',
    );
  }
  return {
    ...dados,
    nome,
    origemId: dados.origem === 'manual' ? null : dados.origemId,
    convidarNovos: dados.origem === 'manual' ? false : dados.convidarNovos,
  };
}

export const textoDoConvite = (nomeDoGrupo: string): string =>
  `Oi, {nome}! Criamos o grupo "${nomeDoGrupo}" no WhatsApp. Quer participar? Responda aqui e mandamos o convite.`;

// Lead (T22): o contato que ainda não é aluno. Regras puras; o tempo chega de fora (porta `Relogio`).
import { diasEntre } from '../../alunos/domain/datas';
import { type DataCivil, dataCivilEm, FUSO_PADRAO } from '../../platform/domain/relogio';

export const ORIGENS_DO_LEAD = ['marketing', 'balcao', 'site', 'indicacao'] as const;
export type OrigemDoLead = (typeof ORIGENS_DO_LEAD)[number];

export const ROTULO_DA_ORIGEM: Readonly<Record<OrigemDoLead, string>> = {
  marketing: 'Marketing',
  balcao: 'Balcão',
  site: 'Site',
  indicacao: 'Indicação',
};

export const SITUACOES_DO_LEAD = ['novo', 'respondido', 'convertido', 'perdido'] as const;
export type SituacaoDoLead = (typeof SITUACOES_DO_LEAD)[number];

export const ROTULO_DA_SITUACAO_DO_LEAD: Readonly<Record<SituacaoDoLead, string>> = {
  novo: 'Novo',
  respondido: 'Respondido',
  convertido: 'Convertido',
  perdido: 'Perdido',
};

/** Sem resposta há mais de 24 h, o lead vira pendência no Início. */
export const HORAS_PARA_AGUARDAR_RETORNO = 24;
/** Um cadastro de aluno com o mesmo telefone converte o lead aberto criado há até 90 dias. */
export const DIAS_PARA_CONVERTER_PELO_TELEFONE = 90;

const UMA_HORA_MS = 60 * 60 * 1000;

export interface Lead {
  id: string;
  nome: string;
  /** Só dígitos. */
  telefone: string;
  origem: OrigemDoLead;
  /** O que a pessoa procurou ("Aula experimental"). */
  interesse: string | null;
  situacao: SituacaoDoLead;
  criadoEm: Date;
  respondidoEm: Date | null;
  convertidoEm: Date | null;
  perdidoEm: Date | null;
  alunoId: string | null;
}

/** Aberto é o que ainda pode virar aluno: novo ou respondido. */
export const leadAberto = (lead: Pick<Lead, 'situacao'>): boolean =>
  lead.situacao === 'novo' || lead.situacao === 'respondido';

export const horasEsperando = (criadoEm: Date, agora: Date): number =>
  Math.floor((agora.getTime() - criadoEm.getTime()) / UMA_HORA_MS);

/** Dias de calendário de São Paulo: criado há 90 dias converte, há 91 não. */
export function converteComOTelefone(
  lead: Pick<Lead, 'situacao' | 'criadoEm'>,
  hoje: DataCivil,
): boolean {
  return (
    leadAberto(lead) &&
    diasEntre(dataCivilEm(lead.criadoEm, FUSO_PADRAO), hoje) <= DIAS_PARA_CONVERTER_PELO_TELEFONE
  );
}

/** "Marina pediu aula experimental há 26 horas". */
export function textoDaEspera(
  lead: Pick<Lead, 'nome' | 'interesse' | 'criadoEm'>,
  agora: Date,
): string {
  const nome = lead.nome.split(' ')[0] ?? lead.nome;
  const horas = horasEsperando(lead.criadoEm, agora);
  const tempo = horas < 48 ? `${horas} horas` : `${Math.floor(horas / 24)} dias`;
  const assunto = lead.interesse ? `pediu ${lead.interesse.toLowerCase()}` : 'entrou em contato';
  return `${nome} ${assunto} há ${tempo}`;
}

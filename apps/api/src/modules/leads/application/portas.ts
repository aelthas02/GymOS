import type { Lead, OrigemDoLead, SituacaoDoLead } from '../domain/lead';

// Portas do domínio leads. O repositório roda no contexto do tenant (RLS) e cuida da cifra e do índice
// cego do telefone (T13c).

export interface NovoLead {
  nome: string;
  telefone: string;
  origem: OrigemDoLead;
  interesse: string | null;
  criadoEm: Date;
}

export type CamposDoLead = Partial<
  Pick<Lead, 'situacao' | 'respondidoEm' | 'convertidoEm' | 'perdidoEm' | 'alunoId'>
>;

export interface FiltroDeLeads {
  situacao?: SituacaoDoLead;
  /** Nome (parte) ou telefone completo. */
  busca?: string;
}

export interface PaginaDeLeads {
  itens: Lead[];
  proximoCursor: string | null;
}

export abstract class RepositorioDeLeads {
  abstract criar(lead: NovoLead): Promise<Lead>;
  abstract porId(id: string): Promise<Lead | null>;
  abstract atualizar(id: string, campos: CamposDoLead): Promise<Lead>;
  /** Mais novos primeiro. */
  abstract listar(
    filtro: FiltroDeLeads,
    paginacao: { limite: number; cursor?: string },
  ): Promise<PaginaDeLeads>;
  /** Novos criados antes do instante, do mais antigo ao mais novo. */
  abstract novosAntesDe(instante: Date): Promise<Lead[]>;
  /** Pelo índice cego do telefone, do mais novo ao mais antigo. */
  abstract porTelefone(telefone: string): Promise<Lead[]>;
  /** Criados de `de` (inclusivo) a `ate` (exclusivo), do mais antigo ao mais novo. */
  abstract criadosEntre(de: Date, ate: Date): Promise<Lead[]>;
  abstract doAluno(alunoId: string): Promise<Lead[]>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

export interface AlunoRecemCadastrado {
  /** Lead de origem informado no cadastro (`/alunos/novo?lead=`). */
  leadId: string | null;
  telefone: string | null;
}

/** O que a conversão precisa do cadastro do aluno. */
export abstract class AlunoDoLead {
  abstract dados(alunoId: string): Promise<AlunoRecemCadastrado | null>;
}

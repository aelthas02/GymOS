import { Injectable } from '@nestjs/common';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import type { ProvedorDeDadosDoTitular } from '../../platform/application/direitos-do-titular';
import type { PendenciaDoInicio, ProvedorDePendencias } from '../../platform/application/inicio';
import { Relogio } from '../../platform/domain/relogio';
import { Leads } from '../application/leads';
import { AlunoDoLead, type AlunoRecemCadastrado, RepositorioDeLeads } from '../application/portas';
import { textoDaEspera } from '../domain/lead';

@Injectable()
export class AlunoDoLeadAdapter extends AlunoDoLead {
  constructor(private readonly alunos: RepositorioDeAlunos) {
    super();
  }

  /** Só o telefone e o lead de origem: nada de dado de saúde. */
  async dados(alunoId: string): Promise<AlunoRecemCadastrado | null> {
    const contato = await this.alunos.contato(alunoId);
    return contato
      ? { leadId: await this.alunos.leadDeOrigem(alunoId), telefone: contato.telefone }
      : null;
  }
}

/** "Lead aguardando retorno": sem resposta há mais de 24 h. */
@Injectable()
export class LeadsAguardandoNoInicio implements ProvedorDePendencias {
  readonly nome = 'leads.aguardando-retorno';
  readonly permissoes = ['crm:ver'] as const;

  constructor(
    private readonly leads: Leads,
    private readonly relogio: Relogio,
  ) {}

  async pendencias(): Promise<PendenciaDoInicio[]> {
    const agora = this.relogio.agora();
    return (await this.leads.aguardandoRetorno()).map((lead) => ({
      id: `lead_aguardando:${lead.id}`,
      tipo: 'lead_aguardando',
      prioridade: 'proxima',
      data: lead.criadoEm.toISOString(),
      titulo: 'Lead aguardando retorno',
      detalhe: textoDaEspera(lead, agora),
      badge: 'Em breve',
      acao: { rotulo: 'Responder', rota: '/crm', parametros: { lead: lead.id } },
    }));
  }
}

/**
 * LGPD: só o lead convertido tem titular (o aluno); a exclusão o apaga (sem guarda legal). O lead que
 * nunca virou aluno fica fora dos direitos do titular, que são por aluno.
 */
@Injectable()
export class DadosDoTitularDosLeads implements ProvedorDeDadosDoTitular {
  readonly dominio = 'leads';

  constructor(private readonly leads: RepositorioDeLeads) {}

  async exportar(alunoId: string): Promise<unknown> {
    return (await this.leads.doAluno(alunoId)).map((lead) => ({
      nome: lead.nome,
      telefone: lead.telefone,
      origem: lead.origem,
      interesse: lead.interesse,
      situacao: lead.situacao,
      criadoEm: lead.criadoEm.toISOString(),
    }));
  }

  async excluirOuAnonimizar(alunoId: string): Promise<{ registros: number }> {
    return { registros: await this.leads.excluirDoAluno(alunoId) };
  }
}

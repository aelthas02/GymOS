import { RepositorioDeLeads } from '../modules/leads/application/portas';
import type { OrigemDoLead, SituacaoDoLead } from '../modules/leads/domain/lead';
import { HOJE_DO_SEED } from './alunos';
import type { ModuloDeSeed } from './modulo-de-seed';

interface LeadDoSeed {
  nome: string;
  telefone: string;
  origem: OrigemDoLead;
  interesse: string;
  /** Horas antes das 09:00 do dia do seed. */
  haHoras: number;
  situacao: Exclude<SituacaoDoLead, 'convertido'>;
}

/**
 * Leads fictícios (T22). "Marina pediu aula experimental há 26 horas" é a pendência de Main.html; os
 * telefones não são de nenhum aluno do seed, então o cadastro deles não converte ninguém por engano.
 */
export const LEADS_DO_SEED: readonly LeadDoSeed[] = [
  {
    nome: 'Marina Teles',
    telefone: '11900000101',
    origem: 'site',
    interesse: 'Aula experimental',
    haHoras: 26,
    situacao: 'novo',
  },
  {
    nome: 'Caio Mendes',
    telefone: '11900000102',
    origem: 'balcao',
    interesse: 'Planos e preços',
    haHoras: 3,
    situacao: 'novo',
  },
  {
    nome: 'Bianca Nunes',
    telefone: '11900000103',
    origem: 'indicacao',
    interesse: 'Aula experimental',
    haHoras: 240,
    situacao: 'respondido',
  },
  {
    nome: 'Heitor Prado',
    telefone: '11900000104',
    origem: 'marketing',
    interesse: 'Musculação',
    haHoras: 600,
    situacao: 'perdido',
  },
];

export const seedDosLeads: ModuloDeSeed = {
  nome: 'leads',
  dependeDe: ['plataforma'],
  async executar(app, contexto) {
    const leads = app.get(RepositorioDeLeads);
    const agora = new Date(`${HOJE_DO_SEED}T09:00:00-03:00`).getTime();
    await contexto.noTenant(async () => {
      for (const { haHoras, situacao, ...dados } of LEADS_DO_SEED) {
        if ((await leads.porTelefone(dados.telefone)).length > 0) {
          continue;
        }
        const criadoEm = new Date(agora - haHoras * 3_600_000);
        const lead = await leads.criar({ ...dados, criadoEm });
        const depois = new Date(criadoEm.getTime() + 3_600_000);
        if (situacao === 'respondido') {
          await leads.atualizar(lead.id, { situacao, respondidoEm: depois });
        }
        if (situacao === 'perdido') {
          await leads.atualizar(lead.id, { situacao, perdidoEm: depois });
        }
      }
    });
  },
};

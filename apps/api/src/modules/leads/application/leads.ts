import { Injectable } from '@nestjs/common';
import { somenteDigitos, validarTelefone } from '@gymos/shared-validation';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { Mensageria } from '../../integracoes/application/mensageria';
import { FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import {
  converteComOTelefone,
  HORAS_PARA_AGUARDAR_RETORNO,
  type Lead,
  leadAberto,
  type OrigemDoLead,
  ORIGENS_DO_LEAD,
  ROTULO_DA_ORIGEM,
} from '../domain/lead';
import { ConflitoDoLeadError, LeadInvalidoError, LeadNaoEncontradoError } from './erros';
import { AlunoDoLead, type FiltroDeLeads, type PaginaDeLeads, RepositorioDeLeads } from './portas';

export const LEADS_POR_PAGINA = 20;
const LIMITE_MAXIMO = 100;

export interface PedidoDeLead {
  nome: string;
  telefone: string;
  origem: OrigemDoLead;
  interesse?: string | null;
}

/**
 * Leads (T22): criados pelo formulário simples do painel ou pelo Marketing (T31a, sem executor),
 * respondidos pelo WhatsApp e convertidos quando a pessoa vira aluno.
 */
@Injectable()
export class Leads {
  constructor(
    private readonly leads: RepositorioDeLeads,
    private readonly alunos: AlunoDoLead,
    private readonly mensageria: Mensageria,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  async criar(executor: Executor | null, pedido: PedidoDeLead): Promise<Lead> {
    const nome = pedido.nome.trim();
    if (nome === '') {
      throw new LeadInvalidoError('O lead precisa de um nome.');
    }
    if (!validarTelefone(pedido.telefone)) {
      throw new LeadInvalidoError('Telefone inválido.');
    }
    if (!ORIGENS_DO_LEAD.includes(pedido.origem)) {
      throw new LeadInvalidoError('Origem inválida.');
    }
    const lead = await this.leads.criar({
      nome,
      telefone: somenteDigitos(pedido.telefone),
      origem: pedido.origem,
      interesse: pedido.interesse?.trim() || null,
      criadoEm: this.relogio.agora(),
    });
    if (executor) {
      await this.atividade.registrar(executor, {
        acao: 'cadastrou-lead',
        detalhe: `${lead.nome} (${ROTULO_DA_ORIGEM[lead.origem]})`,
      });
    }
    return lead;
  }

  async obter(id: string): Promise<Lead> {
    const lead = await this.leads.porId(id);
    if (!lead) {
      throw new LeadNaoEncontradoError();
    }
    return lead;
  }

  listar(
    filtro: FiltroDeLeads,
    paginacao: { limite?: number; cursor?: string } = {},
  ): Promise<PaginaDeLeads> {
    const limite = Math.min(Math.max(paginacao.limite ?? LEADS_POR_PAGINA, 1), LIMITE_MAXIMO);
    return this.leads.listar(filtro, {
      limite,
      ...(paginacao.cursor ? { cursor: paginacao.cursor } : {}),
    });
  }

  /** Novos há mais de 24 h, do que espera há mais tempo ao mais recente. */
  aguardandoRetorno(): Promise<Lead[]> {
    const corte = this.relogio.agora().getTime() - HORAS_PARA_AGUARDAR_RETORNO * 3_600_000;
    return this.leads.novosAntesDe(new Date(corte));
  }

  criadosEntre(de: Date, ate: Date): Promise<Lead[]> {
    return this.leads.criadosEntre(de, ate);
  }

  /**
   * "Responder": envia pelo WhatsApp da academia (finalidade `transacional`, resposta a um contato que
   * a pessoa começou) e marca o lead como respondido. Sem texto, só marca (resposta dada por fora).
   */
  async responder(executor: Executor, id: string, mensagem?: string): Promise<Lead> {
    const lead = await this.exigirAberto(id);
    const texto = mensagem?.trim() ?? '';
    if (texto !== '') {
      const envio = await this.mensageria.enviarAContato({ telefone: lead.telefone, texto });
      if (!envio.enviada) {
        throw new ConflitoDoLeadError(
          envio.motivo === 'whatsapp_nao_conectado'
            ? 'Conecte o WhatsApp em Configurações para responder por aqui.'
            : 'O WhatsApp não aceitou a mensagem. Tente de novo.',
        );
      }
    }
    const respondido = await this.leads.atualizar(id, {
      situacao: 'respondido',
      respondidoEm: lead.respondidoEm ?? this.relogio.agora(),
    });
    await this.atividade.registrar(executor, { acao: 'respondeu-lead', detalhe: lead.nome });
    return respondido;
  }

  async perder(executor: Executor, id: string): Promise<Lead> {
    const lead = await this.exigirAberto(id);
    const perdido = await this.leads.atualizar(id, {
      situacao: 'perdido',
      perdidoEm: this.relogio.agora(),
    });
    await this.atividade.registrar(executor, { acao: 'encerrou-lead', detalhe: lead.nome });
    return perdido;
  }

  /**
   * Conversão (consumidor de AlunoCadastrado). Com `leadId` no cadastro (`/alunos/novo?lead=`), vale o
   * vínculo, mesmo que o lead esteja perdido ou antigo. Sem ele, o telefone igual ao de um lead aberto
   * dos últimos 90 dias converte o mais recente.
   */
  async aoCadastrarAluno(alunoId: string): Promise<Lead | null> {
    const aluno = await this.alunos.dados(alunoId);
    if (!aluno) {
      return null;
    }
    const vinculado = aluno.leadId ? await this.leads.porId(aluno.leadId) : null;
    if (vinculado) {
      return vinculado.situacao === 'convertido' ? null : this.converter(vinculado.id, alunoId);
    }
    if (!aluno.telefone) {
      return null;
    }
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const doTelefone = (await this.leads.porTelefone(aluno.telefone)).find((lead) =>
      converteComOTelefone(lead, hoje),
    );
    return doTelefone ? this.converter(doTelefone.id, alunoId) : null;
  }

  private converter(id: string, alunoId: string): Promise<Lead> {
    return this.leads.atualizar(id, {
      situacao: 'convertido',
      convertidoEm: this.relogio.agora(),
      alunoId,
    });
  }

  private async exigirAberto(id: string): Promise<Lead> {
    const lead = await this.obter(id);
    if (!leadAberto(lead)) {
      throw new ConflitoDoLeadError('Este lead já foi encerrado.');
    }
    return lead;
  }
}

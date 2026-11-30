import { Injectable } from '@nestjs/common';
import type { Executor } from '../../alunos/application/autoria';
import { somarDias } from '../../alunos/domain/datas';
import { instanteEmSaoPaulo } from '../../aulas/domain/aula';
import { RepositorioDeMensagens } from '../../integracoes/application/portas';
import { Leads } from '../../leads/application/leads';
import type { Lead } from '../../leads/domain/lead';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { DadosDoMarketingInvalidosError, NaoEncontradoNoMarketingError } from '../domain/erros';
import type { CanalDePublicacao, Publicacao } from '../domain/publicacao';
import { segundaDaSemana } from '../domain/regras';
import {
  RepositorioDeContatosDoMarketing,
  RepositorioDeEnvios,
  RepositorioDePublicacoes,
  type SituacaoDoEnvio,
} from './portas';

export interface LinhaDeResultado {
  publicacaoId: string;
  publicacao: string;
  canal: CanalDePublicacao;
  alcance: number;
  cliques: number;
  novosContatos: number;
}

export interface ResultadosDoMes {
  mes: string;
  publicacoes: number;
  /** Canais diferentes em que algo saiu. */
  canaisUsados: number;
  /** Instagram e Facebook. */
  alcanceTotal: number;
  /** Mensagens em massa pelo WhatsApp. */
  mensagensEnviadas: number;
  /** Com entrega confirmada pelo provedor. */
  mensagensEntregues: number;
  /** Entregues sobre enviadas, em pontos-base. */
  entreguesBps: number;
  /** Leads com origem `marketing` criados no mês. */
  novosContatos: number;
  /** Desses, quantos viraram alunos. */
  viraramAlunos: number;
  linhas: LinhaDeResultado[];
}

export interface ItemDaAgenda {
  tipo: 'publicacao' | 'mensagem';
  id: string;
  titulo: string;
  canais: string[];
  quando: Date;
  situacao: Publicacao['situacao'] | SituacaoDoEnvio;
  /** Só nas publicações (a cor do cartão). */
  modeloDeArte: Publicacao['modeloDeArte'] | null;
}

export interface AgendaDaSemana {
  de: DataCivil;
  ate: DataCivil;
  itens: ItemDaAgenda[];
}

export interface NovoContato {
  nome: string;
  telefone: string;
  interesse?: string | null;
  /** Publicação de onde a pessoa veio. */
  publicacaoId?: string;
  canal?: CanalDePublicacao;
}

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

function intervaloDoMes(mes: string): { de: Date; ate: Date } {
  if (!MES.test(mes)) {
    throw new DadosDoMarketingInvalidosError('Informe o mês no formato AAAA-MM.');
  }
  const [ano = 0, numero = 0] = mes.split('-').map(Number);
  const proximo = new Date(Date.UTC(ano, numero, 1)).toISOString().slice(0, 10);
  return {
    de: instanteEmSaoPaulo(`${mes}-01` as DataCivil, '00:00'),
    ate: instanteEmSaoPaulo(proximo as DataCivil, '00:00'),
  };
}

/** "Calendário e resultados" (MktResultados.html) e a chegada de novos contatos. */
@Injectable()
export class ResultadosDoMarketing {
  constructor(
    private readonly publicacoes: RepositorioDePublicacoes,
    private readonly envios: RepositorioDeEnvios,
    private readonly mensagens: RepositorioDeMensagens,
    private readonly contatos: RepositorioDeContatosDoMarketing,
    private readonly leads: Leads,
    private readonly relogio: Relogio,
  ) {}

  /** O lead nasce no CRM (T22) com origem `marketing`; aqui fica de qual publicação ele veio. */
  async registrarContato(executor: Executor, dados: NovoContato): Promise<Lead> {
    const publicacao = dados.publicacaoId ? await this.publicacoes.porId(dados.publicacaoId) : null;
    if (dados.publicacaoId && !publicacao) {
      throw new NaoEncontradoNoMarketingError('Publicação', 'a');
    }
    if (publicacao && publicacao.situacao !== 'publicada') {
      throw new DadosDoMarketingInvalidosError('Esta publicação ainda não saiu.');
    }
    if (publicacao && dados.canal && !publicacao.canais.includes(dados.canal)) {
      throw new DadosDoMarketingInvalidosError('A publicação não saiu neste canal.');
    }
    const lead = await this.leads.criar(executor, {
      nome: dados.nome,
      telefone: dados.telefone,
      origem: 'marketing',
      interesse: dados.interesse ?? null,
    });
    await this.contatos.registrar({
      leadId: lead.id,
      publicacaoId: publicacao?.id ?? null,
      canal: dados.canal ?? null,
      registradoEm: lead.criadoEm,
    });
    return lead;
  }

  async doMes(mes?: string): Promise<ResultadosDoMes> {
    const doPedido = mes ?? this.relogio.hojeEm(FUSO_PADRAO).slice(0, 7);
    const { de, ate } = intervaloDoMes(doPedido);
    const publicadas = await this.publicacoes.publicadasEntre(de, ate);
    const contatos = await this.contatos.dasPublicacoes(publicadas.map((p) => p.id));
    const linhas = publicadas.flatMap((publicacao) =>
      publicacao.canais.flatMap((canal) => {
        const entregas = publicacao.entregas.filter((e) => e.canal === canal && e.idExterno);
        return entregas.length === 0
          ? []
          : [
              {
                publicacaoId: publicacao.id,
                publicacao: publicacao.titulo,
                canal,
                alcance: entregas.reduce((soma, e) => soma + e.alcance, 0),
                cliques: entregas.reduce((soma, e) => soma + e.cliques, 0),
                novosContatos: contatos.filter(
                  (c) => c.publicacaoId === publicacao.id && c.canal === canal,
                ).length,
              },
            ];
      }),
    );
    const enviadas = await this.envios.enviadasEntre('whatsapp', de, ate);
    const entregues = await this.mensagens.contarEntregues(
      enviadas.filter((id): id is string => id !== null),
    );
    const doMarketing = (await this.leads.criadosEntre(de, ate)).filter(
      (lead) => lead.origem === 'marketing',
    );
    return {
      mes: doPedido,
      publicacoes: publicadas.length,
      canaisUsados: new Set(linhas.map((linha) => linha.canal)).size,
      alcanceTotal: linhas
        .filter((linha) => linha.canal !== 'whatsapp')
        .reduce((soma, linha) => soma + linha.alcance, 0),
      mensagensEnviadas: enviadas.length,
      mensagensEntregues: entregues,
      entreguesBps: enviadas.length === 0 ? 0 : Math.round((entregues * 10_000) / enviadas.length),
      novosContatos: doMarketing.length,
      viraramAlunos: doMarketing.filter((lead) => lead.situacao === 'convertido').length,
      linhas: linhas.sort((a, b) => b.alcance - a.alcance),
    };
  }

  /** Ids das publicações do mês, para "atualizar métricas". */
  async publicadasDoMes(mes?: string): Promise<string[]> {
    const { de, ate } = intervaloDoMes(mes ?? this.relogio.hojeEm(FUSO_PADRAO).slice(0, 7));
    return (await this.publicacoes.publicadasEntre(de, ate)).map((publicacao) => publicacao.id);
  }

  /** Publicações e campanhas da semana (segunda a domingo) do dia informado. */
  async agenda(dia?: DataCivil): Promise<AgendaDaSemana> {
    const segunda = segundaDaSemana(dia ?? this.relogio.hojeEm(FUSO_PADRAO));
    const de = instanteEmSaoPaulo(segunda, '00:00');
    const ate = instanteEmSaoPaulo(somarDias(segunda, 7), '00:00');
    const publicacoes: ItemDaAgenda[] = (await this.publicacoes.daAgenda(de, ate)).map((p) => ({
      tipo: 'publicacao',
      id: p.id,
      titulo: p.titulo,
      canais: p.canais,
      quando: (p.publicadaEm ?? p.agendadaPara) as Date,
      situacao: p.situacao,
      modeloDeArte: p.modeloDeArte,
    }));
    const mensagens: ItemDaAgenda[] = (await this.envios.daAgenda(de, ate))
      // O convite automático é rotina do grupo, não um compromisso da agenda.
      .filter((envio) => envio.origem !== 'convite')
      .map((envio) => ({
        tipo: 'mensagem',
        id: envio.id,
        titulo: envio.nome,
        canais: [envio.canal],
        quando: envio.agendadoPara,
        situacao: envio.situacao,
        modeloDeArte: null,
      }));
    return {
      de: segunda,
      ate: somarDias(segunda, 6),
      itens: [...publicacoes, ...mensagens].sort((a, b) => a.quando.getTime() - b.quando.getTime()),
    };
  }
}

import { Injectable } from '@nestjs/common';
import { MAXIMO_DE_PARCELAS_DO_PERSONAL, parcelasPermitidas } from '../../cobranca/domain/cartao';
import { somarDias } from '../../alunos/domain/datas';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { diaEHorarioDe, instanteDaAgenda, segundaDe } from '../domain/agenda';
import {
  pacotesAcabando,
  saldoDoPacote,
  sessaoDevolvida,
  SESSOES_DE_PACOTE_ACABANDO,
} from '../domain/personal';
import { type ComoPagar, PacotesDePersonal } from './pacotes';
import { RepositorioDeConfiguracaoDaSaude } from './portas';
import {
  ReceitaDePersonal,
  RepositorioDePacotes,
  RepositorioDeSessoes,
} from './portas-do-personal';
import { SessoesDePersonal } from './sessoes';

export interface ResumoDoPersonal {
  sessoesNaSemana: number;
  sessoesHoje: number;
  pacotesAtivos: number;
  receitaNoMesCentavos: number;
  /** Primeiro dia do mês da receita. */
  mes: DataCivil;
  pacotesAcabando: number;
  sessoesDoPacoteAcabando: number;
}

export interface PacoteNoApp {
  id: string;
  sessoes: number;
  restantes: number;
  vencidas: number;
  venceEm: DataCivil;
  aguardandoPagamento: boolean;
  pagamento: ComoPagar | null;
  valorCentavos: number;
  /** Até quantas vezes o pacote que espera pagamento pode ser pago no cartão (E5). */
  parcelasNoCartao: number;
}

export interface SessaoNoApp {
  id: string;
  data: DataCivil;
  horario: string;
  duracaoMinutos: number;
  situacao: 'aguardando' | 'confirmada';
  professorId: string;
  professorNome: string;
  /** Cancelar agora devolve a sessão ao pacote. */
  cancelamentoDevolveASessao: boolean;
  /** Ainda dentro do prazo configurado para mexer na sessão sem perdê-la. */
  podeRemarcar: boolean;
}

export interface PersonalNoApp {
  sessoesRestantes: number;
  cancelamentoSemPerderHoras: number;
  duracaoMinutos: number;
  pacotes: PacoteNoApp[];
  proximas: SessaoNoApp[];
  professores: Array<{ id: string; nome: string }>;
}

/** Os indicadores da aba Personal e o que o app do aluno mostra (T34). */
@Injectable()
export class PainelDoPersonal {
  constructor(
    private readonly sessoes: RepositorioDeSessoes,
    private readonly pacotes: RepositorioDePacotes,
    private readonly receita: ReceitaDePersonal,
    private readonly vendas: PacotesDePersonal,
    private readonly agenda: SessoesDePersonal,
    private readonly configuracoes: RepositorioDeConfiguracaoDaSaude,
    private readonly relogio: Relogio,
  ) {}

  async resumo(): Promise<ResumoDoPersonal> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const segunda = segundaDe(hoje);
    const entre = (de: DataCivil, ate: DataCivil): [Date, Date] => [
      instanteDaAgenda(de, '00:00'),
      instanteDaAgenda(ate, '00:00'),
    ];
    const mes = `${hoje.slice(0, 7)}-01` as DataCivil;
    const proximoMes = `${somarDias(mes, 31).slice(0, 7)}-01` as DataCivil;
    const vigentes = await this.pacotes.vigentes(hoje);
    return {
      sessoesNaSemana: await this.sessoes.contarEntre(...entre(segunda, somarDias(segunda, 7))),
      sessoesHoje: await this.sessoes.contarEntre(...entre(hoje, somarDias(hoje, 1))),
      pacotesAtivos: vigentes.filter((pacote) => saldoDoPacote(pacote, hoje).disponiveis > 0)
        .length,
      receitaNoMesCentavos: await this.receita.entre(...entre(mes, proximoMes)),
      mes,
      pacotesAcabando: pacotesAcabando(vigentes, hoje),
      sessoesDoPacoteAcabando: SESSOES_DE_PACOTE_ACABANDO,
    };
  }

  async noApp(alunoId: string): Promise<PersonalNoApp> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const agora = this.relogio.agora();
    const config = await this.configuracoes.personal();
    const pacotes: PacoteNoApp[] = [];
    // Em sequência: a transação do tenant tem uma conexão só.
    for (const pacote of await this.pacotes.doAluno(alunoId)) {
      if (pacote.situacao === 'cancelado') {
        continue;
      }
      const { disponiveis, vencidas } = saldoDoPacote(pacote, hoje);
      pacotes.push({
        id: pacote.id,
        sessoes: pacote.sessoes,
        restantes: disponiveis,
        vencidas,
        venceEm: pacote.venceEm,
        aguardandoPagamento: pacote.situacao === 'aguardando_pagamento',
        pagamento: await this.vendas.comoPagar(pacote),
        valorCentavos: pacote.valorCentavos,
        parcelasNoCartao: parcelasPermitidas(pacote.valorCentavos, MAXIMO_DE_PARCELAS_DO_PERSONAL),
      });
    }
    const linhas = await this.sessoes.proximas(agora, undefined, alunoId);
    const professores = await this.agenda.nomesDosProfessores(linhas.map((s) => s.professorId));
    return {
      sessoesRestantes: pacotes.reduce((total, pacote) => total + pacote.restantes, 0),
      cancelamentoSemPerderHoras: config.cancelamentoSemPerderHoras,
      duracaoMinutos: config.duracaoMinutos,
      pacotes,
      proximas: linhas.map((sessao) => {
        const noPrazo = sessaoDevolvida(sessao.inicio, agora, config.cancelamentoSemPerderHoras);
        return {
          id: sessao.id,
          ...diaEHorarioDe(sessao.inicio),
          duracaoMinutos: (sessao.fim.getTime() - sessao.inicio.getTime()) / 60_000,
          situacao: sessao.situacao === 'aguardando' ? 'aguardando' : 'confirmada',
          professorId: sessao.professorId,
          professorNome: professores.get(sessao.professorId) ?? '',
          cancelamentoDevolveASessao: noPrazo,
          // O mesmo prazo do cancelamento: depois dele, o aluno só cancela.
          podeRemarcar: noPrazo && sessao.inicio > agora,
        };
      }),
      professores: await this.agenda.professores(),
    };
  }
}

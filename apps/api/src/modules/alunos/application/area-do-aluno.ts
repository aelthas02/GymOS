import { Injectable } from '@nestjs/common';
import { type Centavos, centavos, ratear } from '@gymos/shared-money';
import { DireitosDoTitular } from '../../platform/application/direitos-do-titular';
import { Consentimentos } from '../../platform/application/protecao-de-dados';
import {
  type DecisaoDeConsentimento,
  dependeDeAceite,
  FINALIDADES,
  type Finalidade,
} from '../../platform/domain/consentimento';
import { type DataCivil, dataCivilEm, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { avisoDeRenovacao } from '../domain/renovacao';
import { Alunos } from './alunos';
import { RegistroDeAtividade } from './autoria';
import { ConfiguracaoDosContratos, Contratos, type SituacaoDoAluno } from './contratos';
import { RepositorioDePlanos, RepositorioDeSolicitacoesDeExclusao } from './portas';

export interface MeuContrato extends SituacaoDoAluno {
  nome: string;
  alunoDesde: DataCivil;
  plano: { nome: string; modalidades: string[]; valorDaParcelaCentavos: Centavos } | null;
  diasParaOFim: number | null;
  avisarRenovacao: boolean;
  podeTrancar: boolean;
  trancamentoMaximoDias: number;
}

export interface MeusDados {
  nome: string;
  email: string | null;
  telefone: string | null;
  cpf: string;
  dataNascimento: DataCivil | null;
  consentimentos: { finalidade: Finalidade; aceito: boolean }[];
  exclusaoSolicitadaEm: Date | null;
}

/**
 * O que o próprio aluno vê e faz no app (T33): o resumo do contrato, os dados pessoais, os
 * consentimentos e os direitos do titular (exportar e pedir a exclusão, T13c).
 */
@Injectable()
export class AreaDoAluno {
  constructor(
    private readonly alunos: Alunos,
    private readonly contratos: Contratos,
    private readonly configuracao: ConfiguracaoDosContratos,
    private readonly planos: RepositorioDePlanos,
    private readonly consentimentos: Consentimentos,
    private readonly direitos: DireitosDoTitular,
    private readonly solicitacoes: RepositorioDeSolicitacoesDeExclusao,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  async meuContrato(alunoId: string): Promise<MeuContrato> {
    const [situacao, aluno, config] = await Promise.all([
      this.contratos.situacao(alunoId),
      this.alunos.obter(alunoId, alunoId),
      this.configuracao.obter(),
    ]);
    const contrato = situacao.contrato;
    const plano = contrato ? await this.planos.porId(contrato.planoId) : null;
    const estado = situacao.avaliacao?.estado ?? null;
    const aviso = avisoDeRenovacao(contrato?.fim ?? null, estado, this.hoje());
    return {
      ...situacao,
      nome: aluno.nome,
      alunoDesde: dataCivilEm(aluno.criadoEm, FUSO_PADRAO),
      plano: contrato
        ? {
            nome: contrato.planoNome,
            modalidades: [...(plano?.modalidades ?? [])],
            valorDaParcelaCentavos:
              ratear(centavos(contrato.valorTotalCentavos), contrato.parcelas)[0] ?? centavos(0),
          }
        : null,
      ...aviso,
      podeTrancar: estado === 'ativo' || estado === 'tolerancia',
      trancamentoMaximoDias: config.trancamentoMaximoDias,
    };
  }

  async meusDados(alunoId: string): Promise<MeusDados> {
    const [aluno, historico, solicitacao] = await Promise.all([
      this.alunos.obter(alunoId, alunoId),
      this.consentimentos.historico(alunoId),
      this.solicitacoes.doAluno(alunoId),
    ]);
    return {
      nome: aluno.nome,
      email: aluno.email,
      telefone: aluno.telefone,
      cpf: aluno.cpf,
      dataNascimento: aluno.dataNascimento,
      consentimentos: FINALIDADES.filter(dependeDeAceite).map((finalidade) => ({
        finalidade,
        aceito:
          historico.filter((registro) => registro.finalidade === finalidade).at(-1)?.decisao ===
          'aceite',
      })),
      exclusaoSolicitadaEm: solicitacao,
    };
  }

  async decidirConsentimento(
    alunoId: string,
    finalidade: Finalidade,
    decisao: DecisaoDeConsentimento,
  ): Promise<void> {
    await this.consentimentos.registrar({
      alunoId,
      finalidade,
      decisao,
      origem: 'app-do-aluno',
    });
  }

  async exportar(alunoId: string) {
    const exportacao = await this.direitos.exportar(alunoId);
    await this.registrar(alunoId, 'exportou-os-proprios-dados', 'exportação pelo app');
    return exportacao;
  }

  /** Cria o pedido de exclusão; pedir de novo devolve o mesmo pedido. Nada é apagado aqui. */
  async pedirExclusao(alunoId: string): Promise<Date> {
    const anterior = await this.solicitacoes.doAluno(alunoId);
    if (anterior) {
      return anterior;
    }
    const agora = this.relogio.agora();
    await this.solicitacoes.criar(alunoId, agora);
    await this.registrar(alunoId, 'pediu-exclusao-de-dados', 'pedido feito pelo app');
    return agora;
  }

  private async registrar(
    alunoId: string,
    acao: 'exportou-os-proprios-dados' | 'pediu-exclusao-de-dados',
    detalhe: string,
  ): Promise<void> {
    const { nome } = await this.alunos.obter(alunoId, alunoId);
    await this.atividade.registrarDoAluno({ id: alunoId, nome }, { acao, detalhe });
  }

  private hoje(): DataCivil {
    return dataCivilEm(this.relogio.agora(), FUSO_PADRAO);
  }
}

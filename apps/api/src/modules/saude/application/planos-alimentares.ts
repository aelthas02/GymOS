import { Injectable } from '@nestjs/common';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import { Notificador } from '../../avisos/application/notificador';
import { RepositorioDeFuncionarios } from '../../funcionarios/application/portas';
import { Consentimentos } from '../../platform/application/protecao-de-dados';
import { Relogio } from '../../platform/domain/relogio';
import {
  PlanoAlimentarInvalidoError,
  type SituacaoDoPlano,
  type SituacaoEscolhida,
  validarPlano,
} from '../domain/plano-alimentar';
import { AgendaDaNutricao } from './agenda-da-nutricao';
import { NOME_DE_ALUNO_REMOVIDO } from './consultas';
import { NaoEncontradoError, SemConsentimentoError } from './erros';
import {
  type ObjetivoECalorias,
  type PlanoAlimentar,
  RepositorioDePlanosAlimentares,
  type ResumoDoPlano,
} from './portas-da-nutricao';

const ORIGEM_DO_CONSENTIMENTO = 'painel:saude';

export interface PedidoDePlano {
  alunoId: string;
  objetivo: string;
  kcal: number;
  orientacoes?: string | null;
  alunoAutorizou: boolean;
  enviarAoApp: boolean;
}

export interface PlanoNaLista {
  id: string;
  alunoId: string;
  alunoNome: string;
  situacao: SituacaoDoPlano;
  enviado: boolean;
  /** Nulos quando o aluno retirou a autorização. */
  objetivo: string | null;
  kcal: number | null;
}

export interface PaginaDePlanos {
  itens: PlanoNaLista[];
  proximoCursor: string | null;
}

export interface PlanoAberto extends PlanoAlimentar {
  alunoNome: string;
  profissionalNome: string;
}

/**
 * Planos alimentares (T30b). Dado de saúde, com as regras do T30a: cifrado, só com o consentimento
 * `dados_de_saude` e cada leitura no log de acesso. Cada aluno tem um plano atual; o novo arquiva o
 * anterior.
 */
@Injectable()
export class PlanosAlimentares {
  constructor(
    private readonly planos: RepositorioDePlanosAlimentares,
    private readonly agenda: AgendaDaNutricao,
    private readonly alunos: RepositorioDeAlunos,
    private readonly funcionarios: RepositorioDeFuncionarios,
    private readonly consentimentos: Consentimentos,
    private readonly notificador: Notificador,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  /** Os planos atuais, do mais novo ao mais antigo, por cursor. */
  async listar(quem: string, limite: number, cursor?: string): Promise<PaginaDePlanos> {
    const atuais = await this.planos.atuais();
    const inicio = cursor ? atuais.findIndex((plano) => plano.id === cursor) + 1 : 0;
    const pagina = cursor && inicio === 0 ? [] : atuais.slice(inicio, inicio + limite);
    const ids = pagina.map((plano) => plano.alunoId);
    const nomes = await this.alunos.resumos(ids);
    const autorizados = new Set(await this.consentimentos.elegiveis(ids, 'dados_de_saude'));
    const visiveis = pagina.filter((plano) => autorizados.has(plano.alunoId));
    let conteudo = new Map<string, ObjetivoECalorias>();
    if (visiveis.length > 0) {
      conteudo = await this.planos.objetivoECaloriasDaLista(
        visiveis.map((plano) => plano.id),
        quem,
      );
    }
    return {
      itens: pagina.map((plano) => ({
        id: plano.id,
        alunoId: plano.alunoId,
        alunoNome: nomes.get(plano.alunoId)?.nome ?? NOME_DE_ALUNO_REMOVIDO,
        situacao: plano.situacao,
        enviado: plano.enviadoEm !== null,
        objetivo: conteudo.get(plano.id)?.objetivo ?? null,
        kcal: conteudo.get(plano.id)?.kcal ?? null,
      })),
      proximoCursor: inicio + limite < atuais.length ? (pagina.at(-1)?.id ?? null) : null,
    };
  }

  /** O plano inteiro; a leitura vai para o log de acesso em nome de `quem`. */
  async abrir(quem: string, id: string): Promise<PlanoAberto> {
    const resumo = await this.existente(id);
    await this.exigirAutorizacao(resumo.alunoId);
    const plano = await this.planos.abrir(id, quem);
    if (!plano) {
      throw new NaoEncontradoError('Plano alimentar');
    }
    return {
      ...plano,
      alunoNome: await this.nomeDoAluno(plano.alunoId),
      profissionalNome: await this.nomeDoProfissional(plano.profissionalId),
    };
  }

  async criar(executor: Executor, pedido: PedidoDePlano): Promise<{ id: string }> {
    const nome = await this.nomeDoAluno(pedido.alunoId);
    if (!pedido.alunoAutorizou) {
      throw new SemConsentimentoError(
        'Sem a autorização do aluno para dados de saúde, o plano não pode ser salvo.',
      );
    }
    const conteudo = validarPlano(pedido);
    const profissionalId = await this.autorDoPlano(executor.usuarioId);
    if (!(await this.consentimentos.elegivel(pedido.alunoId, 'dados_de_saude'))) {
      await this.consentimentos.registrar({
        alunoId: pedido.alunoId,
        finalidade: 'dados_de_saude',
        decisao: 'aceite',
        origem: ORIGEM_DO_CONSENTIMENTO,
      });
    }
    await this.planos.travarDoAluno(pedido.alunoId);
    await this.planos.arquivarDoAluno(pedido.alunoId);
    const agora = this.relogio.agora();
    const criado = await this.planos.criar({
      ...conteudo,
      alunoId: pedido.alunoId,
      profissionalId,
      situacao: 'ativo',
      criadoEm: agora,
      enviadoEm: pedido.enviarAoApp ? agora : null,
      registradoPorId: executor.usuarioId,
    });
    if (pedido.enviarAoApp) {
      await this.avisar(pedido.alunoId);
    }
    // O log de atividades não leva dado de saúde: só de quem é o plano.
    await this.atividade.registrar(executor, { acao: 'criou-plano-alimentar', detalhe: nome });
    return { id: criado.id };
  }

  /** "Ativo" ou "Revisar". */
  async definirSituacao(
    executor: Executor,
    id: string,
    situacao: SituacaoEscolhida,
  ): Promise<void> {
    const plano = await this.atual(id);
    await this.planos.atualizar(id, { situacao });
    await this.atividade.registrar(executor, {
      acao: 'alterou-plano-alimentar',
      detalhe: `${await this.nomeDoAluno(plano.alunoId)}: ${situacao === 'ativo' ? 'Ativo' : 'Revisar'}`,
    });
  }

  async enviarAoApp(executor: Executor, id: string): Promise<void> {
    const plano = await this.atual(id);
    await this.exigirAutorizacao(plano.alunoId);
    await this.planos.atualizar(id, { enviadoEm: this.relogio.agora() });
    await this.avisar(plano.alunoId);
    await this.atividade.registrar(executor, {
      acao: 'alterou-plano-alimentar',
      detalhe: `${await this.nomeDoAluno(plano.alunoId)}: enviado ao app`,
    });
  }

  /** Se o aluno já autorizou o tratamento de dados de saúde (a chave do formulário). */
  async autorizacaoDoAluno(alunoId: string): Promise<boolean> {
    await this.nomeDoAluno(alunoId);
    return this.consentimentos.elegivel(alunoId, 'dados_de_saude');
  }

  /** App do aluno (T34): o último plano enviado. Sem autorização ou sem envio, nulo. */
  async noApp(alunoId: string): Promise<PlanoAberto | null> {
    if (!(await this.consentimentos.elegivel(alunoId, 'dados_de_saude'))) {
      return null;
    }
    const enviado = (await this.planos.resumosDoAluno(alunoId)).find(
      (plano) => plano.enviadoEm !== null,
    );
    return enviado ? this.abrir(alunoId, enviado.id) : null;
  }

  private async existente(id: string): Promise<ResumoDoPlano> {
    const resumo = await this.planos.resumo(id);
    if (!resumo) {
      throw new NaoEncontradoError('Plano alimentar');
    }
    return resumo;
  }

  private async atual(id: string): Promise<ResumoDoPlano> {
    const resumo = await this.existente(id);
    if (resumo.situacao === 'arquivado') {
      throw new PlanoAlimentarInvalidoError('O plano foi substituído por outro.');
    }
    return resumo;
  }

  private async exigirAutorizacao(alunoId: string): Promise<void> {
    if (!(await this.consentimentos.elegivel(alunoId, 'dados_de_saude'))) {
      throw new SemConsentimentoError(
        'O aluno retirou a autorização para dados de saúde: o plano não pode ser aberto.',
      );
    }
  }

  /** Quem assina o plano: a nutricionista logada ou, para os demais, a da agenda. */
  private async autorDoPlano(usuarioId: string): Promise<string> {
    const proprio = (await this.funcionarios.ativosPorCargo(['nutricionista'])).find(
      (f) => f.usuarioId === usuarioId,
    );
    const autor = proprio ?? (await this.agenda.profissional());
    if (!autor) {
      throw new PlanoAlimentarInvalidoError('Não há nutricionista ativa na equipe.');
    }
    return autor.id;
  }

  /** Sem dado de saúde no texto: o push passa pelo provedor do navegador. */
  private async avisar(alunoId: string): Promise<void> {
    await this.notificador.notificar({
      destinatario: { tipo: 'aluno', id: alunoId },
      tipo: 'saude',
      titulo: 'Plano alimentar',
      texto: 'Há uma atualização para você. Veja em Saúde.',
      link: '/saude',
      push: true,
    });
  }

  private async nomeDoAluno(alunoId: string): Promise<string> {
    const nome = await this.alunos.nome(alunoId);
    if (nome === null) {
      throw new NaoEncontradoError('Aluno');
    }
    return nome;
  }

  private async nomeDoProfissional(id: string): Promise<string> {
    return (await this.funcionarios.porId(id))?.nome ?? 'Funcionário removido';
  }
}

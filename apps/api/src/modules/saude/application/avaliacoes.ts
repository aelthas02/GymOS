import { Injectable } from '@nestjs/common';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import { ehDataCivil } from '../../alunos/domain/datas';
import { type Funcionario, RepositorioDeFuncionarios } from '../../funcionarios/application/portas';
import { CARGOS_DE_ATENDIMENTO } from '../../funcionarios/domain/funcionario';
import { Consentimentos } from '../../platform/application/protecao-de-dados';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import {
  AvaliacaoInvalidaError,
  imcEmDecimos,
  type MedidasInformadas,
  normalizarRestricoes,
  type Prazo,
  prazoDaAvaliacao,
  validarMedidas,
  type Variacoes,
  variacoes,
} from '../domain/avaliacao';
import type { ConfiguracaoDeAvaliacoes } from '../domain/configuracao';
import { NaoEncontradoError, SemConsentimentoError } from './erros';
import { LembretesDeAvaliacao } from './lembretes';
import {
  type Avaliacao,
  type PesoEGordura,
  RepositorioDeAvaliacoes,
  RepositorioDeConfiguracaoDaSaude,
} from './portas';

const ORIGEM_DO_CONSENTIMENTO = 'painel:saude';
const NOME_DESCONHECIDO = 'Aluno removido';

export interface PedidoDeAvaliacao extends MedidasInformadas {
  alunoId: string;
  /** Sem valor, o funcionário ligado ao usuário da sessão. */
  avaliadorId?: string;
  /** Sem valor, hoje. */
  data?: string;
  restricoes?: string | null;
  alunoAutorizou: boolean;
  mostrarNoApp?: boolean;
}

export interface ResumoDasAvaliacoes {
  avaliacoesNoMes: number;
  metaMensal: number;
  aRefazer: number;
  comRestricao: number;
  semAvaliacao: number;
  periodicidadeDias: number;
}

export interface AvaliacaoNaLista extends Prazo {
  id: string;
  alunoId: string;
  alunoNome: string;
  data: DataCivil;
  /** Nulo quando o aluno retirou a autorização: o dado não é mostrado. */
  pesoDecimos: number | null;
  gorduraDecimos: number | null;
}

export interface PaginaDeAvaliacoes {
  itens: AvaliacaoNaLista[];
  proximoCursor: string | null;
}

export interface AvaliacaoAberta extends Avaliacao, Prazo {
  alunoNome: string;
  avaliadorNome: string;
  imcDecimos: number;
}

export interface OpcoesDaAvaliacao extends ConfiguracaoDeAvaliacoes {
  /** O funcionário do usuário, quando ele mesmo avalia; senão, a tela pede o avaliador. */
  avaliadorPadraoId: string | null;
}

export interface AvaliacaoNoApp extends Avaliacao {
  avaliadorNome: string;
  imcDecimos: number;
  variacoes: Variacoes;
}

/** Avaliações físicas (T30a): registro, KPIs, lista, abertura e a última para o app do aluno. */
@Injectable()
export class Avaliacoes {
  constructor(
    private readonly avaliacoes: RepositorioDeAvaliacoes,
    private readonly configuracoes: RepositorioDeConfiguracaoDaSaude,
    private readonly alunos: RepositorioDeAlunos,
    private readonly funcionarios: RepositorioDeFuncionarios,
    private readonly consentimentos: Consentimentos,
    private readonly lembretes: LembretesDeAvaliacao,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  async opcoes(usuarioId: string): Promise<OpcoesDaAvaliacao> {
    const proprio = (await this.avaliadores()).find((f) => f.usuarioId === usuarioId);
    return {
      ...(await this.configuracoes.avaliacoes()),
      avaliadorPadraoId: proprio?.id ?? null,
    };
  }

  /** Se o aluno já autorizou o tratamento de dados de saúde (a chave do formulário). */
  async autorizacaoDoAluno(alunoId: string): Promise<boolean> {
    await this.nomeDoAluno(alunoId);
    return this.consentimentos.elegivel(alunoId, 'dados_de_saude');
  }

  async registrar(executor: Executor, pedido: PedidoDeAvaliacao): Promise<{ id: string }> {
    const nome = await this.nomeDoAluno(pedido.alunoId);
    if (!pedido.alunoAutorizou) {
      throw new SemConsentimentoError();
    }
    const config = await this.configuracoes.avaliacoes();
    const hoje = this.hoje();
    const data = pedido.data ?? hoje;
    if (!ehDataCivil(data) || data > hoje) {
      throw new AvaliacaoInvalidaError('A data da avaliação não pode ser depois de hoje.');
    }
    const avaliador = await this.avaliador(executor.usuarioId, pedido.avaliadorId);
    const medidas = validarMedidas(pedido, config.camposObrigatorios);
    const restricoes = normalizarRestricoes(pedido.restricoes);

    if (!(await this.consentimentos.elegivel(pedido.alunoId, 'dados_de_saude'))) {
      await this.consentimentos.registrar({
        alunoId: pedido.alunoId,
        finalidade: 'dados_de_saude',
        decisao: 'aceite',
        origem: ORIGEM_DO_CONSENTIMENTO,
      });
    }
    const criada = await this.avaliacoes.criar({
      ...medidas,
      alunoId: pedido.alunoId,
      avaliadorId: avaliador.id,
      data,
      restricoes,
      mostrarNoApp: pedido.mostrarNoApp ?? config.mostrarNoAppPorPadrao,
      registradaPorId: executor.usuarioId,
      criadaEm: this.relogio.agora(),
    });
    const [ultima] = await this.avaliacoes.resumosDoAluno(pedido.alunoId);
    if (ultima) {
      await this.lembretes.reagendar(ultima, config);
    }
    // O log de atividades não leva dado de saúde: só quem e de quando.
    await this.atividade.registrar(executor, {
      acao: 'registrou-avaliacao-fisica',
      detalhe: `${nome}, ${formatarDataBr(data, 'data')}`,
    });
    return { id: criada.id };
  }

  async resumo(): Promise<ResumoDasAvaliacoes> {
    const config = await this.configuracoes.avaliacoes();
    const hoje = this.hoje();
    const ultimas = await this.avaliacoes.ultimasPorAluno();
    const avaliados = new Set(ultimas.map((ultima) => ultima.alunoId));
    const todos = await this.alunos.todosOsIds();
    const inicioDoMes = `${hoje.slice(0, 7)}-01` as DataCivil;
    return {
      avaliacoesNoMes: await this.avaliacoes.contarEntre(inicioDoMes, hoje),
      metaMensal: config.metaMensal,
      aRefazer: ultimas.filter(
        (ultima) =>
          prazoDaAvaliacao(ultima.data, hoje, config.periodicidadeDias).situacao === 'refazer',
      ).length,
      comRestricao: ultimas.filter((ultima) => ultima.temRestricoes).length,
      semAvaliacao: todos.filter((id) => !avaliados.has(id)).length,
      periodicidadeDias: config.periodicidadeDias,
    };
  }

  /** A última avaliação de cada aluno, da mais nova para a mais antiga, por cursor. */
  async listar(quem: string, limite: number, cursor?: string): Promise<PaginaDeAvaliacoes> {
    const config = await this.configuracoes.avaliacoes();
    const hoje = this.hoje();
    const ultimas = await this.avaliacoes.ultimasPorAluno();
    const inicio = cursor ? ultimas.findIndex((ultima) => ultima.id === cursor) + 1 : 0;
    const pagina = cursor && inicio === 0 ? [] : ultimas.slice(inicio, inicio + limite);
    const ids = pagina.map((linha) => linha.alunoId);
    const nomes = await this.alunos.resumos(ids);
    const autorizados = new Set(await this.consentimentos.elegiveis(ids, 'dados_de_saude'));
    const visiveis = pagina.filter((linha) => autorizados.has(linha.alunoId));
    let medidas = new Map<string, PesoEGordura>();
    if (visiveis.length > 0) {
      medidas = await this.avaliacoes.pesoEGorduraDaLista(visiveis.map((linha) => linha.id));
      await this.avaliacoes.registrarListagem(quem);
    }
    return {
      itens: pagina.map((linha) => ({
        id: linha.id,
        alunoId: linha.alunoId,
        alunoNome: nomes.get(linha.alunoId)?.nome ?? NOME_DESCONHECIDO,
        data: linha.data,
        pesoDecimos: medidas.get(linha.id)?.pesoDecimos ?? null,
        gorduraDecimos: medidas.get(linha.id)?.gorduraDecimos ?? null,
        ...prazoDaAvaliacao(linha.data, hoje, config.periodicidadeDias),
      })),
      proximoCursor: inicio + limite < ultimas.length ? (pagina.at(-1)?.id ?? null) : null,
    };
  }

  /** "Ver": a avaliação inteira; a leitura vai para o log de acesso em nome de `quem`. */
  async abrir(quem: string, id: string): Promise<AvaliacaoAberta> {
    const resumo = await this.avaliacoes.resumo(id);
    if (!resumo) {
      throw new NaoEncontradoError('Avaliação');
    }
    if (!(await this.consentimentos.elegivel(resumo.alunoId, 'dados_de_saude'))) {
      throw new SemConsentimentoError(
        'O aluno retirou a autorização para dados de saúde: a avaliação não pode ser aberta.',
      );
    }
    const avaliacao = await this.avaliacoes.abrir(id, quem);
    if (!avaliacao) {
      throw new NaoEncontradoError('Avaliação');
    }
    const config = await this.configuracoes.avaliacoes();
    return {
      ...avaliacao,
      alunoNome: await this.nomeDoAluno(avaliacao.alunoId),
      avaliadorNome: await this.nomeDoAvaliador(avaliacao.avaliadorId),
      imcDecimos: imcEmDecimos(avaliacao.pesoDecimos, avaliacao.alturaCm),
      ...prazoDaAvaliacao(avaliacao.data, this.hoje(), config.periodicidadeDias),
    };
  }

  /**
   * App do aluno (T34): a avaliação mais recente marcada "mostrar no app", com as variações em
   * relação à anterior também visível. Sem autorização ou sem nenhuma visível, nulo.
   */
  async ultimaNoApp(alunoId: string): Promise<AvaliacaoNoApp | null> {
    if (!(await this.consentimentos.elegivel(alunoId, 'dados_de_saude'))) {
      return null;
    }
    const visiveis = (await this.avaliacoes.resumosDoAluno(alunoId)).filter(
      (resumo) => resumo.mostrarNoApp,
    );
    const [maisRecente, anterior] = visiveis;
    const atual = maisRecente ? await this.avaliacoes.abrir(maisRecente.id, alunoId) : null;
    if (!atual) {
      return null;
    }
    const antes = anterior ? await this.avaliacoes.abrir(anterior.id, alunoId) : null;
    return {
      ...atual,
      avaliadorNome: await this.nomeDoAvaliador(atual.avaliadorId),
      imcDecimos: imcEmDecimos(atual.pesoDecimos, atual.alturaCm),
      variacoes: variacoes(atual, antes),
    };
  }

  private hoje(): DataCivil {
    return this.relogio.hojeEm(FUSO_PADRAO);
  }

  private async nomeDoAluno(alunoId: string): Promise<string> {
    const nome = await this.alunos.nome(alunoId);
    if (nome === null) {
      throw new NaoEncontradoError('Aluno');
    }
    return nome;
  }

  private async nomeDoAvaliador(avaliadorId: string): Promise<string> {
    return (await this.funcionarios.porId(avaliadorId))?.nome ?? 'Funcionário removido';
  }

  /** Professores e nutricionistas ativos (T26a). */
  private avaliadores(): Promise<Funcionario[]> {
    return this.funcionarios.ativosPorCargo(CARGOS_DE_ATENDIMENTO);
  }

  private async avaliador(usuarioId: string, avaliadorId?: string): Promise<Funcionario> {
    const lista = await this.avaliadores();
    const escolhido = avaliadorId
      ? lista.find((f) => f.id === avaliadorId)
      : lista.find((f) => f.usuarioId === usuarioId);
    if (!escolhido) {
      throw new AvaliacaoInvalidaError(
        'Escolha o avaliador: um professor ou nutricionista ativo da equipe.',
      );
    }
    return escolhido;
  }
}

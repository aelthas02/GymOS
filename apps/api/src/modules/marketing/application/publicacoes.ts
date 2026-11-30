import { Injectable, Logger } from '@nestjs/common';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { ConexoesMeta } from '../../integracoes/application/conexoes-meta';
import { GeradorIA } from '../../integracoes/application/gerador-ia';
import { NOMES_DOS_CANAIS } from '../../integracoes/domain/meta';
import { Relogio } from '../../platform/domain/relogio';
import { CATALOGO_DE_ARTES } from '../domain/arte';
import {
  DadosDoMarketingInvalidosError,
  NaoEncontradoNoMarketingError,
  OperacaoDoMarketingNaoPermitidaError,
} from '../domain/erros';
import {
  type CanalDePublicacao,
  type DadosDaPublicacao,
  destinoDaPublicacao,
  type EntregaDaPublicacao,
  exigirEditavel,
  exigirSituacao,
  FORMATOS_DO_CANAL,
  type FormatoDePublicacao,
  type ModeloDeArte,
  type Publicacao,
  type SituacaoDaPublicacao,
  validarPublicacao,
} from '../domain/publicacao';
import { montarLegenda } from '../domain/regras';
import { Artes } from './artes';
import {
  AcademiaDoMarketing,
  type Pagina,
  type Paginacao,
  RedesSociais,
  RepositorioDeConfiguracaoDoMarketing,
  RepositorioDePublicacoes,
} from './portas';

export const PUBLICACOES_POR_PAGINA = 20;
const LIMITE_MAXIMO = 100;
/** A rede baixa a arte pela URL assinada enquanto publica. */
const VALIDADE_DA_URL_PARA_A_REDE_EM_SEGUNDOS = 3600;

/**
 * Publicações nas redes (MktPublicar.html): criar a arte, pedir para publicar ou agendar, aprovar e
 * acompanhar as métricas. Com "precisa de aprovação", nada sai sem a aprovação: a mesma conta vale
 * ao publicar na hora, ao aprovar e ao executar um agendamento.
 */
@Injectable()
export class Publicacoes {
  private readonly logger = new Logger(Publicacoes.name);

  constructor(
    private readonly repositorio: RepositorioDePublicacoes,
    private readonly configuracao: RepositorioDeConfiguracaoDoMarketing,
    private readonly artes: Artes,
    private readonly redes: RedesSociais,
    private readonly conexoes: ConexoesMeta,
    private readonly ia: GeradorIA,
    private readonly academia: AcademiaDoMarketing,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  listar(
    filtro: { situacao?: SituacaoDaPublicacao },
    paginacao: { limite?: number; cursor?: string } = {},
  ): Promise<Pagina<Publicacao>> {
    const limite = Math.min(Math.max(paginacao.limite ?? PUBLICACOES_POR_PAGINA, 1), LIMITE_MAXIMO);
    const pagina: Paginacao = {
      limite,
      ...(paginacao.cursor ? { cursor: paginacao.cursor } : {}),
    };
    return this.repositorio.listar(filtro, pagina);
  }

  async obter(id: string): Promise<Publicacao> {
    return this.exigir(await this.repositorio.porId(id));
  }

  async criar(executor: Executor, dados: DadosDaPublicacao): Promise<Publicacao> {
    const validada = validarPublicacao(dados);
    const { identidade } = await this.configuracao.obter();
    const criada = await this.repositorio.criar({
      ...validada,
      ...(await this.artes.gerar(validada, identidade)),
      situacao: 'rascunho',
      agendadaPara: null,
      publicadaEm: null,
      enviadaParaAprovacaoEm: null,
      aprovadaPor: null,
      aprovadaEm: null,
      entregas: [],
      criadaPor: executor.usuarioId,
      criadoEm: this.relogio.agora(),
    });
    await this.registrar(executor, 'criou-publicacao', criada);
    return criada;
  }

  /** Editar refaz a arte, volta a rascunho e derruba a aprovação: o gerente aprova o que sai. */
  async editar(executor: Executor, id: string, dados: DadosDaPublicacao): Promise<Publicacao> {
    const atual = this.exigir(await this.repositorio.travar(id));
    exigirEditavel(atual);
    const validada = validarPublicacao(dados);
    const { identidade } = await this.configuracao.obter();
    const artes = await this.artes.gerar(validada, identidade);
    const editada = await this.repositorio.atualizar(id, {
      ...validada,
      ...artes,
      situacao: 'rascunho',
      agendadaPara: null,
      enviadaParaAprovacaoEm: null,
      aprovadaPor: null,
      aprovadaEm: null,
      entregas: [],
    });
    await this.artes.remover(atual);
    await this.registrar(executor, 'editou-publicacao', editada);
    return editada;
  }

  async excluir(executor: Executor, id: string): Promise<void> {
    const atual = this.exigir(await this.repositorio.travar(id));
    exigirEditavel(atual);
    await this.repositorio.excluir(id);
    await this.artes.remover(atual);
    await this.registrar(executor, 'excluiu-publicacao', atual);
  }

  /** "Publicar agora" (sem data) ou "Agendar". Com aprovação obrigatória, vai para o gerente. */
  async pedirPublicacao(executor: Executor, id: string, agendarPara?: Date): Promise<Publicacao> {
    const atual = this.exigir(await this.repositorio.travar(id));
    exigirSituacao(
      atual,
      ['rascunho', 'agendada', 'falhou'],
      atual.situacao === 'aguardando_aprovacao'
        ? 'A publicação está esperando a aprovação do gerente.'
        : 'A publicação já saiu.',
    );
    if (atual.canais.length === 0) {
      throw new DadosDoMarketingInvalidosError('Escolha ao menos um canal.');
    }
    const agora = this.relogio.agora();
    if (agendarPara && agendarPara <= agora) {
      throw new DadosDoMarketingInvalidosError('Escolha um horário no futuro para agendar.');
    }
    await this.exigirCanaisConectados(atual.canais);
    const { regras } = await this.configuracao.obter();
    const pedida = await this.repositorio.atualizar(id, {
      agendadaPara: agendarPara ?? null,
      entregas: [],
    });
    const destino = destinoDaPublicacao(pedida, regras.precisaAprovacao, agora);
    if (destino === 'aprovar') {
      const aguardando = await this.repositorio.atualizar(id, {
        situacao: 'aguardando_aprovacao',
        enviadaParaAprovacaoEm: agora,
      });
      await this.registrar(executor, 'pediu-aprovacao-de-publicacao', aguardando);
      return aguardando;
    }
    const resultado =
      destino === 'agendar'
        ? await this.repositorio.atualizar(id, { situacao: 'agendada' })
        : await this.publicar(pedida);
    await this.registrar(executor, 'pediu-publicacao', resultado);
    return resultado;
  }

  /** O gerente aprova: sai na hora ou fica agendada para o horário pedido. */
  async aprovar(executor: Executor, id: string): Promise<Publicacao> {
    const atual = this.exigir(await this.repositorio.travar(id));
    exigirSituacao(atual, ['aguardando_aprovacao'], 'Não há aprovação pendente nesta publicação.');
    const agora = this.relogio.agora();
    const aprovada = await this.repositorio.atualizar(id, {
      aprovadaPor: executor.usuarioId,
      aprovadaEm: agora,
    });
    await this.registrar(executor, 'aprovou-publicacao', aprovada);
    return destinoDaPublicacao(aprovada, true, agora) === 'agendar'
      ? this.repositorio.atualizar(id, { situacao: 'agendada' })
      : this.publicar(aprovada);
  }

  async recusar(executor: Executor, id: string): Promise<Publicacao> {
    const atual = this.exigir(await this.repositorio.travar(id));
    exigirSituacao(atual, ['aguardando_aprovacao'], 'Não há aprovação pendente nesta publicação.');
    const recusada = await this.repositorio.atualizar(id, {
      situacao: 'rascunho',
      agendadaPara: null,
      enviadaParaAprovacaoEm: null,
    });
    await this.registrar(executor, 'recusou-publicacao', recusada);
    return recusada;
  }

  // ---------- Rotina ----------

  aSair(): Promise<string[]> {
    return this.repositorio.aSair(this.relogio.agora());
  }

  /** Executa um agendamento vencido; se a aprovação passou a ser exigida, volta para o gerente. */
  async executarAgendada(id: string): Promise<void> {
    const atual = await this.repositorio.travar(id);
    const agora = this.relogio.agora();
    if (atual?.situacao !== 'agendada' || (atual.agendadaPara && atual.agendadaPara > agora)) {
      return;
    }
    const { regras } = await this.configuracao.obter();
    if (destinoDaPublicacao(atual, regras.precisaAprovacao, agora) === 'aprovar') {
      await this.repositorio.atualizar(id, {
        situacao: 'aguardando_aprovacao',
        enviadaParaAprovacaoEm: agora,
      });
      return;
    }
    await this.publicar(atual);
  }

  /** Relê alcance e cliques de cada entrega. A rede que falhar mantém os números anteriores. */
  async atualizarMetricas(id: string): Promise<void> {
    const atual = await this.repositorio.travar(id);
    if (atual?.situacao !== 'publicada') {
      return;
    }
    const entregas: EntregaDaPublicacao[] = [];
    for (const entrega of atual.entregas) {
      const conta = entrega.idExterno ? await this.conexoes.credencial(entrega.canal) : null;
      if (!entrega.idExterno || !conta) {
        entregas.push(entrega);
        continue;
      }
      try {
        const metricas = await this.redes.metricas({
          canal: entrega.canal,
          formato: entrega.formato,
          conta,
          idExterno: entrega.idExterno,
        });
        entregas.push({ ...entrega, ...metricas, metricasEm: this.relogio.agora().toISOString() });
      } catch (err) {
        this.logger.warn({ err, canal: entrega.canal }, 'A rede não devolveu as métricas');
        entregas.push(entrega);
      }
    }
    await this.repositorio.atualizar(id, { entregas });
  }

  // ---------- Legenda ----------

  /**
   * "Sugerir legenda com IA". No "Aluno destaque", o título e o texto costumam levar o nome do aluno,
   * que a IA não pode receber: só o modelo segue.
   */
  async sugerirLegenda(pedido: {
    modeloDeArte: ModeloDeArte;
    titulo: string;
    texto: string;
  }): Promise<string> {
    const academia = await this.academia.atual();
    const semTexto = pedido.modeloDeArte === 'aluno_destaque';
    const resposta = await this.ia.gerar({
      finalidade: 'marketing.sugerir-legenda',
      instrucao:
        'Escreva em português uma legenda curta, para rede social, de uma publicação de academia. Não use hashtags.',
      dados: {
        academia: academia.nome,
        modelo: CATALOGO_DE_ARTES[pedido.modeloDeArte].nome,
        ...(semTexto ? {} : { titulo: pedido.titulo, texto: pedido.texto }),
      },
      formato: { legenda: 'texto' },
    });
    const legenda = resposta['legenda'];
    return typeof legenda === 'string' ? legenda : '';
  }

  // ---------- Interno ----------

  private async publicar(publicacao: Publicacao): Promise<Publicacao> {
    const { regras } = await this.configuracao.obter();
    const entregas: EntregaDaPublicacao[] = [];
    for (const canal of publicacao.canais) {
      const conta = await this.conexoes.credencial(canal);
      const legenda = montarLegenda(
        publicacao.legendas[canal] ?? publicacao.legenda,
        regras.hashtags,
      );
      for (const formato of FORMATOS_DO_CANAL[canal]) {
        entregas.push(await this.entregar(publicacao, canal, formato, legenda, conta));
      }
    }
    const saiu = entregas.some((entrega) => entrega.idExterno !== null);
    return this.repositorio.atualizar(publicacao.id, {
      situacao: saiu ? 'publicada' : 'falhou',
      publicadaEm: saiu ? this.relogio.agora() : null,
      entregas,
    });
  }

  private async entregar(
    publicacao: Publicacao,
    canal: CanalDePublicacao,
    formato: FormatoDePublicacao,
    legenda: string,
    conta: { contaId: string; token: string } | null,
  ): Promise<EntregaDaPublicacao> {
    const base = { canal, formato, alcance: 0, cliques: 0, metricasEm: null };
    if (!conta) {
      return { ...base, idExterno: null, erro: `${NOMES_DOS_CANAIS[canal]} não está conectado.` };
    }
    try {
      // O feed é quadrado; stories e status são verticais.
      const chave = formato === 'feed' ? publicacao.arteFeedChave : publicacao.arteStoriesChave;
      const { idExterno } = await this.redes.publicar({
        canal,
        formato,
        conta,
        imagemUrl: await this.artes.url(chave, VALIDADE_DA_URL_PARA_A_REDE_EM_SEGUNDOS),
        legenda: formato === 'stories' ? '' : legenda,
      });
      return { ...base, idExterno, erro: null };
    } catch (err) {
      this.logger.error({ err, canal, formato }, 'A rede recusou a publicação');
      return {
        ...base,
        idExterno: null,
        erro: `${NOMES_DOS_CANAIS[canal]} não aceitou a publicação.`,
      };
    }
  }

  private async exigirCanaisConectados(canais: readonly CanalDePublicacao[]): Promise<void> {
    const desconectados: string[] = [];
    for (const canal of canais) {
      if ((await this.conexoes.estado(canal)).estado !== 'conectado') {
        desconectados.push(NOMES_DOS_CANAIS[canal]);
      }
    }
    if (desconectados.length > 0) {
      throw new OperacaoDoMarketingNaoPermitidaError(
        `Conecte em Configurações ou desmarque: ${desconectados.join(', ')}.`,
      );
    }
  }

  private exigir(publicacao: Publicacao | null): Publicacao {
    if (!publicacao) {
      throw new NaoEncontradoNoMarketingError('Publicação', 'a');
    }
    return publicacao;
  }

  private registrar(
    executor: Executor,
    acao:
      | 'criou-publicacao'
      | 'editou-publicacao'
      | 'excluiu-publicacao'
      | 'pediu-aprovacao-de-publicacao'
      | 'pediu-publicacao'
      | 'aprovou-publicacao'
      | 'recusou-publicacao',
    publicacao: Publicacao,
  ): Promise<void> {
    return this.atividade.registrar(executor, { acao, detalhe: publicacao.titulo });
  }
}

import { Injectable } from '@nestjs/common';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { somarDias } from '../../alunos/domain/datas';
import { ConexoesMeta } from '../../integracoes/application/conexoes-meta';
import { FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import {
  NaoEncontradoNoMarketingError,
  OperacaoDoMarketingNaoPermitidaError,
} from '../domain/erros';
import {
  type DadosDoGrupo,
  type Grupo,
  type SituacaoDoGrupo,
  type SituacaoDoMembro,
  situacaoDoGrupo,
  textoDoConvite,
  vagasDoGrupo,
  validarGrupo,
} from '../domain/grupo';
import { EnviosDeMarketing, CONTAGEM_VAZIA, type EnvioComContagem } from './envios';
import {
  AlunosDoMarketing,
  EquipeDoMarketing,
  type OpcaoDeGrupo,
  RepositorioDeGrupos,
  TurmasDoMarketing,
} from './portas';
import { PublicosDoMarketing } from './publicos';

/** "Quem é da aula": reservou nos últimos 30 dias ou tem reserva nos próximos 14. */
const DIAS_PASSADOS_DA_TURMA = 30;
const DIAS_FUTUROS_DA_TURMA = 14;
export const INTERVALO_DA_SINCRONIA_MS = 60 * 60 * 1000;

export interface GrupoComResumo extends Grupo {
  origemNome: string | null;
  membros: number;
  situacao: SituacaoDoGrupo;
}

export interface MembroDoGrupo {
  id: string;
  nome: string;
  /** Na equipe, todos são membros. */
  situacao: SituacaoDoMembro;
}

export interface ResultadoDaInclusao {
  /** Entraram como convidados. */
  convidados: number;
  /** Sem aceite de marketing: não entram nem são convidados. */
  semConsentimento: number;
  semVaga: number;
}

const NADA_INCLUIDO: ResultadoDaInclusao = { convidados: 0, semConsentimento: 0, semVaga: 0 };

/** Grupos de WhatsApp (MktGrupos.html): membros, convite automático e aviso ao grupo. */
@Injectable()
export class GruposDeMarketing {
  constructor(
    private readonly repositorio: RepositorioDeGrupos,
    private readonly alunos: AlunosDoMarketing,
    private readonly turmas: TurmasDoMarketing,
    private readonly equipe: EquipeDoMarketing,
    private readonly publicos: PublicosDoMarketing,
    private readonly envios: EnviosDeMarketing,
    private readonly conexoes: ConexoesMeta,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  /** "Aula ou turma" e planos do "Adicionar alunos por". */
  async opcoes(): Promise<{ planos: OpcaoDeGrupo[]; aulas: OpcaoDeGrupo[] }> {
    return { planos: await this.alunos.planos(), aulas: await this.turmas.turmas() };
  }

  async listar(): Promise<GrupoComResumo[]> {
    const grupos = await this.repositorio.listar();
    const contagens = await this.repositorio.contarMembros();
    const { planos, aulas } = await this.opcoes();
    const nomes = new Map([...planos, ...aulas].map((opcao) => [opcao.id, opcao.nome]));
    const equipe = grupos.some((grupo) => grupo.tipo === 'equipe')
      ? (await this.equipe.ativos()).length
      : 0;
    return grupos.map((grupo) => {
      const membros = grupo.tipo === 'equipe' ? equipe : (contagens.get(grupo.id) ?? 0);
      return {
        ...grupo,
        origemNome: grupo.origemId ? (nomes.get(grupo.origemId) ?? null) : null,
        membros,
        situacao: situacaoDoGrupo(membros),
      };
    });
  }

  async obter(id: string): Promise<GrupoComResumo> {
    const grupo = (await this.listar()).find((item) => item.id === id);
    if (!grupo) {
      throw new NaoEncontradoNoMarketingError('Grupo');
    }
    return grupo;
  }

  async criar(
    executor: Executor,
    dados: DadosDoGrupo,
  ): Promise<{ grupo: GrupoComResumo; inclusao: ResultadoDaInclusao }> {
    const validado = await this.validar(dados);
    const grupo = await this.repositorio.criar(validado, this.relogio.agora());
    const inclusao = await this.incluirDaOrigem(grupo, executor.usuarioId);
    await this.atividade.registrar(executor, {
      acao: 'criou-grupo-de-marketing',
      detalhe: grupo.nome,
    });
    return { grupo: await this.obter(grupo.id), inclusao };
  }

  async editar(executor: Executor, id: string, dados: DadosDoGrupo): Promise<GrupoComResumo> {
    const atual = await this.exigir(id);
    const validado = await this.validar(dados, id);
    if ((atual.tipo === 'equipe') !== (validado.tipo === 'equipe')) {
      throw new OperacaoDoMarketingNaoPermitidaError(
        'Um grupo de alunos não vira grupo da equipe, nem o contrário.',
      );
    }
    await this.repositorio.atualizar(id, validado);
    await this.atividade.registrar(executor, {
      acao: 'editou-grupo-de-marketing',
      detalhe: validado.nome,
    });
    return this.obter(id);
  }

  async excluir(executor: Executor, id: string): Promise<void> {
    const grupo = await this.exigir(id);
    await this.repositorio.excluir(id, this.relogio.agora());
    await this.atividade.registrar(executor, {
      acao: 'excluiu-grupo-de-marketing',
      detalhe: grupo.nome,
    });
  }

  async membros(id: string): Promise<MembroDoGrupo[]> {
    const grupo = await this.exigir(id);
    if (grupo.tipo === 'equipe') {
      return (await this.equipe.ativos()).map((pessoa) => ({ ...pessoa, situacao: 'membro' }));
    }
    const membros = (await this.repositorio.membros(id)).filter(
      (membro) => membro.situacao !== 'removido',
    );
    const nomes = await this.alunos.nomes(membros.map((membro) => membro.alunoId));
    return membros
      .flatMap((membro) => {
        const nome = nomes.get(membro.alunoId);
        return nome === undefined ? [] : [{ id: membro.alunoId, nome, situacao: membro.situacao }];
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  /** Inclusão à mão: quem foi removido antes pode voltar. */
  async adicionar(
    executor: Executor,
    id: string,
    alunoIds: readonly string[],
  ): Promise<ResultadoDaInclusao> {
    const grupo = await this.exigirDeAlunos(id);
    const nomes = await this.alunos.nomes(alunoIds);
    const inclusao = await this.incluir(
      grupo,
      alunoIds.filter((alunoId) => nomes.has(alunoId)),
      executor.usuarioId,
      false,
    );
    await this.atividade.registrar(executor, {
      acao: 'editou-grupo-de-marketing',
      detalhe: `${grupo.nome}: ${inclusao.convidados} convidado(s)`,
    });
    return inclusao;
  }

  /** `membro` confirma que o aluno entrou; `removido` o tira e o convite automático não o traz. */
  async definirSituacao(
    executor: Executor,
    id: string,
    alunoId: string,
    situacao: Extract<SituacaoDoMembro, 'membro' | 'removido'>,
  ): Promise<void> {
    const grupo = await this.exigirDeAlunos(id);
    const atual = (await this.repositorio.membros(id)).find((m) => m.alunoId === alunoId);
    if (!atual || atual.situacao === 'removido') {
      throw new NaoEncontradoNoMarketingError('Membro');
    }
    await this.repositorio.definirMembros(id, [alunoId], situacao, atual.adicionadoEm);
    await this.atividade.registrar(executor, {
      acao: 'editou-grupo-de-marketing',
      detalhe: `${grupo.nome}: membro ${situacao === 'membro' ? 'confirmado' : 'removido'}`,
    });
  }

  /** "Enviar aviso": mensagem individual a cada membro, com as regras de marketing. */
  async enviarAviso(
    executor: Executor,
    id: string,
    pedido: { texto: string; agendarPara?: Date },
  ): Promise<EnvioComContagem> {
    const grupo = await this.exigirDeAlunos(id);
    const envio = await this.envios.enfileirar({
      nome: `Aviso: ${grupo.nome}`,
      origem: 'grupo',
      texto: pedido.texto,
      alvo: { tipo: 'grupo', grupoId: id },
      canal: 'whatsapp',
      grupoId: id,
      criadoPor: executor.usuarioId,
      ...(pedido.agendarPara ? { agendarPara: pedido.agendarPara } : {}),
    });
    await this.atividade.registrar(executor, { acao: 'criou-campanha', detalhe: envio.nome });
    return { ...envio, destinatarios: { ...CONTAGEM_VAZIA } };
  }

  // ---------- Convite automático (rotina) ----------

  /** Grupos com convite automático que não são sincronizados há uma hora. */
  async aSincronizar(): Promise<string[]> {
    const corte = this.relogio.agora().getTime() - INTERVALO_DA_SINCRONIA_MS;
    return (await this.repositorio.listar())
      .filter(
        (grupo) =>
          grupo.convidarNovos && (!grupo.sincronizadoEm || grupo.sincronizadoEm.getTime() <= corte),
      )
      .map((grupo) => grupo.id);
  }

  async sincronizar(id: string): Promise<ResultadoDaInclusao> {
    const grupo = await this.repositorio.travar(id);
    return grupo?.convidarNovos ? this.incluirDaOrigem(grupo, null) : NADA_INCLUIDO;
  }

  // ---------- Interno ----------

  private async incluirDaOrigem(
    grupo: Grupo,
    criadoPor: string | null,
  ): Promise<ResultadoDaInclusao> {
    if (grupo.origem === 'manual' || !grupo.origemId) {
      return NADA_INCLUIDO;
    }
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const daOrigem =
      grupo.origem === 'plano'
        ? await this.alunos.doPlano(grupo.origemId)
        : await this.turmas.alunosDaAula(
            grupo.origemId,
            somarDias(hoje, -DIAS_PASSADOS_DA_TURMA),
            somarDias(hoje, DIAS_FUTUROS_DA_TURMA),
          );
    const inclusao = await this.incluir(grupo, daOrigem, criadoPor, true);
    await this.repositorio.atualizar(grupo.id, { sincronizadoEm: this.relogio.agora() });
    return inclusao;
  }

  /**
   * Inclui como convidados quem aceitou marketing e ainda não está no grupo, até o limite, e manda o
   * convite pela fila (horário, aceite e limite semanal). Sem WhatsApp conectado, ficam sem convite.
   */
  private async incluir(
    grupo: Grupo,
    alunoIds: readonly string[],
    criadoPor: string | null,
    respeitarRemocao: boolean,
  ): Promise<ResultadoDaInclusao> {
    const membros = await this.repositorio.membros(grupo.id);
    const fora = new Set(
      membros
        .filter((membro) => respeitarRemocao || membro.situacao !== 'removido')
        .map((membro) => membro.alunoId),
    );
    const novos = [...new Set(alunoIds)].filter((id) => !fora.has(id));
    if (novos.length === 0) {
      return NADA_INCLUIDO;
    }
    const { comAceite, semConsentimento } = await this.publicos.comConsentimento(novos);
    const vagas = vagasDoGrupo(membros.filter((m) => m.situacao !== 'removido').length);
    const convidados = comAceite.slice(0, vagas);
    if (convidados.length > 0) {
      await this.repositorio.definirMembros(
        grupo.id,
        convidados,
        'convidado',
        this.relogio.agora(),
      );
      if (await this.conexoes.whatsappConectado()) {
        await this.envios.enfileirar({
          nome: `Convite: ${grupo.nome}`,
          origem: 'convite',
          texto: textoDoConvite(grupo.nome),
          alvo: { tipo: 'alunos', alunoIds: convidados },
          canal: 'whatsapp',
          grupoId: grupo.id,
          criadoPor,
        });
      }
    }
    return {
      convidados: convidados.length,
      semConsentimento,
      semVaga: comAceite.length - convidados.length,
    };
  }

  private async validar(dados: DadosDoGrupo, id?: string): Promise<DadosDoGrupo> {
    const validado = validarGrupo(dados);
    const outro = await this.repositorio.porNome(validado.nome);
    if (outro && outro.id !== id) {
      throw new OperacaoDoMarketingNaoPermitidaError('Já existe um grupo com este nome.');
    }
    if (validado.origem !== 'manual') {
      const { planos, aulas } = await this.opcoes();
      const opcoes = validado.origem === 'plano' ? planos : aulas;
      if (!opcoes.some((opcao) => opcao.id === validado.origemId)) {
        throw new NaoEncontradoNoMarketingError(
          validado.origem === 'plano' ? 'Plano' : 'Aula',
          validado.origem === 'plano' ? 'o' : 'a',
        );
      }
    }
    return validado;
  }

  private async exigir(id: string): Promise<Grupo> {
    const grupo = await this.repositorio.porId(id);
    if (!grupo) {
      throw new NaoEncontradoNoMarketingError('Grupo');
    }
    return grupo;
  }

  private async exigirDeAlunos(id: string): Promise<Grupo> {
    const grupo = await this.exigir(id);
    if (grupo.tipo === 'equipe') {
      throw new OperacaoDoMarketingNaoPermitidaError(
        'O grupo da equipe acompanha o cadastro de funcionários e não recebe envios de marketing.',
      );
    }
    return grupo;
  }
}

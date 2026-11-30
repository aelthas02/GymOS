import { Injectable } from '@nestjs/common';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { ConexoesMeta } from '../../integracoes/application/conexoes-meta';
import { Mensageria } from '../../integracoes/application/mensageria';
import { Consentimentos } from '../../platform/application/protecao-de-dados';
import { Relogio } from '../../platform/domain/relogio';
import {
  DadosDoMarketingInvalidosError,
  NaoEncontradoNoMarketingError,
  OperacaoDoMarketingNaoPermitidaError,
} from '../domain/erros';
import { nomeDoPublico, type Publico, validarPublico } from '../domain/publico';
import {
  cabeNoLimite,
  type CanalDeEnvio,
  dentroDoHorario,
  montarMensagem,
  proximaAbertura,
  semanaDe,
  validarTextoDaMensagem,
} from '../domain/regras';
import {
  type AlvoDoEnvio,
  type ContagemDeDestinatarios,
  type Envio,
  type OrigemDoEnvio,
  type Pagina,
  RepositorioDeConfiguracaoDoMarketing,
  RepositorioDeEnvios,
  RepositorioDeGrupos,
  RepositorioDeModelos,
} from './portas';
import { PublicosDoMarketing } from './publicos';

export const ENVIOS_POR_PAGINA = 20;
const LIMITE_MAXIMO = 100;
const ASSUNTO_DO_EMAIL = 'Novidades da sua academia';

export interface EnvioComContagem extends Envio {
  destinatarios: ContagemDeDestinatarios;
}

export const CONTAGEM_VAZIA: ContagemDeDestinatarios = {
  pendente: 0,
  enviada: 0,
  falha: 0,
  sem_consentimento: 0,
  limite_semanal: 0,
  cancelada: 0,
};

export interface PedidoDeCampanha {
  texto: string;
  publico: Publico;
  canal: CanalDeEnvio;
  /** "Agendar"; sem ele é "Enviar agora". */
  agendarPara?: Date;
  /** Modelo usado: conta o uso e dá nome à campanha. */
  modeloId?: string;
}

export interface NovaFila {
  nome: string;
  origem: OrigemDoEnvio;
  texto: string;
  alvo: AlvoDoEnvio;
  canal: CanalDeEnvio;
  agendarPara?: Date;
  modeloId?: string | null;
  grupoId?: string | null;
  criadoPor: string | null;
}

/**
 * Campanhas em massa. Toda campanha é de finalidade `marketing` e entra numa fila com hora marcada:
 * fora do horário permitido, na próxima abertura. Quem envia é o `DespachoDeEnvios`.
 */
@Injectable()
export class EnviosDeMarketing {
  constructor(
    private readonly envios: RepositorioDeEnvios,
    private readonly modelos: RepositorioDeModelos,
    private readonly configuracao: RepositorioDeConfiguracaoDoMarketing,
    private readonly conexoes: ConexoesMeta,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  async listar(
    paginacao: { limite?: number; cursor?: string } = {},
  ): Promise<Pagina<EnvioComContagem>> {
    const limite = Math.min(Math.max(paginacao.limite ?? ENVIOS_POR_PAGINA, 1), LIMITE_MAXIMO);
    const pagina = await this.envios.listar({
      limite,
      ...(paginacao.cursor ? { cursor: paginacao.cursor } : {}),
    });
    return { ...pagina, itens: await this.comContagem(pagina.itens) };
  }

  async obter(id: string): Promise<EnvioComContagem> {
    const envio = await this.envios.porId(id);
    if (!envio) {
      throw new NaoEncontradoNoMarketingError('Envio');
    }
    const [comContagem] = await this.comContagem([envio]);
    return comContagem as EnvioComContagem;
  }

  async criarCampanha(executor: Executor, pedido: PedidoDeCampanha): Promise<EnvioComContagem> {
    const publico = validarPublico(pedido.publico);
    if (publico.tipo === 'leads') {
      throw new OperacaoDoMarketingNaoPermitidaError(
        'Leads não têm aceite de mensagens de marketing registrado e não recebem envio em massa.',
      );
    }
    const modelo = pedido.modeloId ? await this.modelos.porId(pedido.modeloId) : null;
    if (pedido.modeloId && !modelo) {
      throw new NaoEncontradoNoMarketingError('Modelo');
    }
    const envio = await this.enfileirar({
      nome: modelo?.nome ?? nomeDoPublico(publico),
      origem: 'campanha',
      texto: pedido.texto,
      alvo: { tipo: 'publico', publico },
      canal: pedido.canal,
      modeloId: modelo?.id ?? null,
      criadoPor: executor.usuarioId,
      ...(pedido.agendarPara ? { agendarPara: pedido.agendarPara } : {}),
    });
    if (modelo) {
      await this.modelos.contarUso(modelo.id);
    }
    await this.atividade.registrar(executor, {
      acao: 'criou-campanha',
      detalhe: `${envio.nome} (${nomeDoPublico(publico)})`,
    });
    return { ...envio, destinatarios: { ...CONTAGEM_VAZIA } };
  }

  /** Põe na fila, na hora pedida ou na próxima abertura do horário permitido. */
  async enfileirar(fila: NovaFila): Promise<Envio> {
    const agora = this.relogio.agora();
    if (fila.agendarPara && fila.agendarPara <= agora) {
      throw new DadosDoMarketingInvalidosError('Escolha um horário no futuro para agendar.');
    }
    if (fila.canal === 'whatsapp' && !(await this.conexoes.whatsappConectado())) {
      throw new OperacaoDoMarketingNaoPermitidaError(
        'Conecte o WhatsApp em Configurações para enviar mensagens.',
      );
    }
    const { regras } = await this.configuracao.obter();
    return this.envios.criar({
      nome: fila.nome,
      origem: fila.origem,
      modeloId: fila.modeloId ?? null,
      grupoId: fila.grupoId ?? null,
      alvo: fila.alvo,
      texto: validarTextoDaMensagem(fila.texto),
      canal: fila.canal,
      situacao: 'agendado',
      agendadoPara: proximaAbertura(fila.agendarPara ?? agora, regras),
      criadoPor: fila.criadoPor,
      criadoEm: agora,
    });
  }

  /** Cancela o que ainda não saiu; o que já foi enviado continua contado. */
  async cancelar(executor: Executor, id: string): Promise<EnvioComContagem> {
    const envio = await this.envios.travar(id);
    if (!envio) {
      throw new NaoEncontradoNoMarketingError('Envio');
    }
    if (envio.situacao === 'enviado' || envio.situacao === 'cancelado') {
      throw new OperacaoDoMarketingNaoPermitidaError('Este envio já terminou.');
    }
    await this.envios.cancelarPendentes(id);
    await this.envios.atualizar(id, { situacao: 'cancelado', concluidoEm: this.relogio.agora() });
    await this.atividade.registrar(executor, { acao: 'cancelou-campanha', detalhe: envio.nome });
    return this.obter(id);
  }

  private async comContagem(envios: readonly Envio[]): Promise<EnvioComContagem[]> {
    const contagens = await this.envios.contagens(envios.map((envio) => envio.id));
    return envios.map((envio) => ({
      ...envio,
      destinatarios: contagens.get(envio.id) ?? { ...CONTAGEM_VAZIA },
    }));
  }
}

export type PassoDoDespacho = 'continuar' | 'fora_do_horario' | 'ignorado';

/**
 * Despacho de um envio em passos, um por transação (a rotina orquestra): preparar a lista, enviar um
 * aluno de cada vez e concluir. Assim uma campanha grande não prende uma transação e uma falha não
 * desfaz o registro do que já saiu. Na hora de cada envio valem de novo o horário, o aceite e o
 * limite semanal.
 */
@Injectable()
export class DespachoDeEnvios {
  constructor(
    private readonly envios: RepositorioDeEnvios,
    private readonly grupos: RepositorioDeGrupos,
    private readonly publicos: PublicosDoMarketing,
    private readonly configuracao: RepositorioDeConfiguracaoDoMarketing,
    private readonly consentimentos: Consentimentos,
    private readonly mensageria: Mensageria,
    private readonly relogio: Relogio,
  ) {}

  prontos(): Promise<string[]> {
    return this.envios.prontos(this.relogio.agora());
  }

  /** Resolve o público na hora do envio e devolve quem falta enviar. */
  async preparar(envioId: string): Promise<string[]> {
    const envio = await this.envios.travar(envioId);
    const agora = this.relogio.agora();
    if (
      !envio ||
      (envio.situacao !== 'agendado' && envio.situacao !== 'enviando') ||
      envio.agendadoPara > agora
    ) {
      return [];
    }
    // Aviso ou convite de um grupo que foi excluído depois de entrar na fila não sai.
    if (envio.grupoId && !(await this.grupos.porId(envio.grupoId))) {
      await this.envios.cancelarPendentes(envioId);
      await this.envios.atualizar(envioId, { situacao: 'cancelado', concluidoEm: agora });
      return [];
    }
    const { regras } = await this.configuracao.obter();
    if (!dentroDoHorario(agora, regras)) {
      await this.envios.atualizar(envioId, { agendadoPara: proximaAbertura(agora, regras) });
      return [];
    }
    if (!envio.preparadoEm) {
      const { comAceite, semConsentimento } = await this.publicos.comConsentimento(
        await this.alvo(envio),
      );
      await this.envios.adicionarDestinatarios(envioId, comAceite);
      await this.envios.atualizar(envioId, {
        situacao: 'enviando',
        preparadoEm: agora,
        semConsentimento,
      });
    }
    return this.envios.pendentes(envioId);
  }

  async enviarUm(envioId: string, destinatarioId: string): Promise<PassoDoDespacho> {
    const destinatario = await this.envios.travarDestinatario(destinatarioId);
    const envio = await this.envios.porId(envioId);
    if (destinatario?.situacao !== 'pendente' || envio?.situacao !== 'enviando') {
      return 'ignorado';
    }
    const agora = this.relogio.agora();
    const { regras } = await this.configuracao.obter();
    if (!dentroDoHorario(agora, regras)) {
      await this.envios.atualizar(envioId, { agendadoPara: proximaAbertura(agora, regras) });
      return 'fora_do_horario';
    }
    const { alunoId } = destinatario;
    await this.envios.travarAluno(alunoId);
    if (!(await this.consentimentos.elegivel(alunoId, 'marketing'))) {
      await this.envios.atualizarDestinatario(destinatarioId, { situacao: 'sem_consentimento' });
      return 'continuar';
    }
    const { de, ate } = semanaDe(agora);
    const enviadas = (await this.envios.enviadasPorAluno([alunoId], de, ate)).get(alunoId) ?? 0;
    if (!cabeNoLimite(enviadas, regras.limitePorSemana)) {
      await this.envios.atualizarDestinatario(destinatarioId, { situacao: 'limite_semanal' });
      return 'continuar';
    }
    const resultado = await this.mensageria.enviar({
      alunoId,
      finalidade: 'marketing',
      contexto: 'marketing',
      canal: envio.canal,
      assunto: ASSUNTO_DO_EMAIL,
      modelo: montarMensagem(envio.texto, regras, envio.canal),
    });
    await this.envios.atualizarDestinatario(
      destinatarioId,
      resultado.enviada
        ? { situacao: 'enviada', mensagemId: resultado.mensagemId, enviadaEm: agora }
        : { situacao: 'falha', motivo: resultado.motivo, mensagemId: resultado.mensagemId },
    );
    return 'continuar';
  }

  /**
   * Erro inesperado num aluno: não dá para saber se a mensagem saiu, e mensagem de marketing repetida
   * é pior que perdida, então não há nova tentativa.
   */
  async desistir(destinatarioId: string): Promise<void> {
    const destinatario = await this.envios.travarDestinatario(destinatarioId);
    if (destinatario?.situacao === 'pendente') {
      await this.envios.atualizarDestinatario(destinatarioId, {
        situacao: 'falha',
        motivo: 'erro_interno',
      });
    }
  }

  async concluir(envioId: string): Promise<void> {
    const envio = await this.envios.travar(envioId);
    if (envio?.situacao !== 'enviando' || (await this.envios.pendentes(envioId)).length > 0) {
      return;
    }
    const agora = this.relogio.agora();
    await this.envios.atualizar(envioId, { situacao: 'enviado', concluidoEm: agora });
    const contagem = (await this.envios.contagens([envioId])).get(envioId);
    if (envio.origem === 'grupo' && envio.grupoId && (contagem?.enviada ?? 0) > 0) {
      await this.grupos.atualizar(envio.grupoId, { ultimaMensagemEm: agora });
    }
  }

  private async alvo({ alvo, grupoId }: Envio): Promise<string[]> {
    if (alvo.tipo === 'publico') {
      return this.publicos.alcancados(alvo.publico);
    }
    const membros = grupoId ? await this.grupos.membros(grupoId) : [];
    if (alvo.tipo === 'grupo') {
      return membros
        .filter((membro) => membro.situacao !== 'removido')
        .map((membro) => membro.alunoId);
    }
    // Quem foi removido do grupo antes de o convite sair não o recebe.
    const removidos = new Set(
      membros.filter((membro) => membro.situacao === 'removido').map((membro) => membro.alunoId),
    );
    return alvo.alunoIds.filter((alunoId) => !removidos.has(alunoId));
  }
}

import { Injectable } from '@nestjs/common';
import { Relogio } from '../../platform/domain/relogio';
import { VALIDADE_DA_SINCRONIZACAO_MS, VALIDADE_DO_COMANDO_MS } from '../domain/dispositivo';
import { CadastrosBiometricos } from './biometria';
import { Dispositivos } from './dispositivos';
import { DispositivoInvalidoError, NaoEncontradoError } from './erros';
import {
  type AgenteDaCatraca,
  type ComandoDoAgente,
  RepositorioDeAgentes,
  RepositorioDeComandos,
  RepositorioDeDispositivos,
} from './portas';

export type ResultadoDoTeste =
  | { estado: 'aguardando' }
  | { estado: 'ok'; latenciaEmMs: number }
  | { estado: 'falhou'; motivo: string | null }
  | { estado: 'expirou' };

export type EstadoDaSincronizacao = 'aguardando' | 'concluida' | 'falhou' | 'expirou';

/** "Sincronizar alunos" de um agente: o último pedido e a última carga concluída. */
export interface SincronizacaoDoAgente {
  agenteId: string;
  agenteNome: string;
  ultima: {
    comandoId: string;
    estado: EstadoDaSincronizacao;
    alunos: number | null;
    motivo: string | null;
    solicitadaEm: Date;
    respondidaEm: Date | null;
  } | null;
  ultimaConcluidaEm: Date | null;
  alunosNaUltimaConcluida: number | null;
}

const alunosDa = (comando: ComandoDoAgente | undefined): number | null => {
  const alunos = comando?.resposta?.['alunos'];
  return typeof alunos === 'number' ? alunos : null;
};

export interface RespostaDoAgente {
  ok: boolean;
  erro?: string | null;
  /** Referência do cadastro biométrico no equipamento (nunca o template). */
  referencia?: string | null;
  /** Alunos no cache depois da carga completa (`sincronizar_alunos`). */
  alunos?: number | null;
}

/**
 * Comandos do servidor ao agente (T23b): o agente os busca no batimento e responde por
 * `POST /agente/comandos/:id/resposta`. "Testar conexão" é um `ping` e a tela consulta o resultado.
 */
@Injectable()
export class ComandosDoAgente {
  constructor(
    private readonly comandos: RepositorioDeComandos,
    private readonly agentes: RepositorioDeAgentes,
    private readonly dispositivos: RepositorioDeDispositivos,
    private readonly servicoDeDispositivos: Dispositivos,
    private readonly biometrias: CadastrosBiometricos,
    private readonly relogio: Relogio,
  ) {}

  /** Envia um ping ao agente (de um dispositivo ou direto, no Passo 4) e devolve o id para consultar. */
  async testarConexao(alvo: {
    agenteId?: string;
    dispositivoId?: string;
  }): Promise<{ comandoId: string }> {
    let agenteId = alvo.agenteId ?? null;
    if (alvo.dispositivoId) {
      const dispositivo = await this.dispositivos.porId(alvo.dispositivoId);
      if (!dispositivo) {
        throw new NaoEncontradoError('Dispositivo');
      }
      agenteId = dispositivo.agenteId;
      if (!agenteId) {
        throw new DispositivoInvalidoError(
          'O dispositivo ainda não está ligado a um agente pareado.',
        );
      }
    }
    const agente = agenteId ? await this.agentes.porId(agenteId) : null;
    if (!agente) {
      throw new NaoEncontradoError('Agente');
    }
    if (agente.revogadoEm) {
      throw new DispositivoInvalidoError('O agente foi revogado: pareie de novo.');
    }
    const agora = this.relogio.agora();
    const comando = await this.comandos.criar({
      agenteId: agente.id,
      dispositivoId: alvo.dispositivoId ?? null,
      tipo: 'ping',
      dados: {},
      expiraEm: new Date(agora.getTime() + VALIDADE_DO_COMANDO_MS),
    });
    return { comandoId: comando.id };
  }

  async resultadoDoTeste(comandoId: string): Promise<ResultadoDoTeste> {
    const comando = await this.comandos.porId(comandoId);
    if (comando?.tipo !== 'ping') {
      throw new NaoEncontradoError('Teste de conexão');
    }
    return this.resultado(comando);
  }

  /**
   * "Sincronizar alunos" (Configurações › Catraca): pede a carga completa do cache a cada agente
   * pareado e não revogado. O agente busca no próximo batimento e responde com o total de alunos.
   */
  async sincronizarAlunos(): Promise<{ itens: { agenteId: string; comandoId: string }[] }> {
    const agentes = (await this.agentes.listar()).filter((agente) => !agente.revogadoEm);
    if (agentes.length === 0) {
      throw new DispositivoInvalidoError(
        'Nenhum agente pareado: pareie o agente da catraca primeiro.',
      );
    }
    const expiraEm = new Date(this.relogio.agora().getTime() + VALIDADE_DA_SINCRONIZACAO_MS);
    const itens: { agenteId: string; comandoId: string }[] = [];
    for (const agente of agentes) {
      const comando = await this.comandos.criar({
        agenteId: agente.id,
        dispositivoId: null,
        tipo: 'sincronizar_alunos',
        dados: {},
        expiraEm,
      });
      itens.push({ agenteId: agente.id, comandoId: comando.id });
    }
    return { itens };
  }

  /** Situação da sincronização de cada agente não revogado. */
  async sincronizacoes(): Promise<SincronizacaoDoAgente[]> {
    const [agentes, ultimos, concluidos] = await Promise.all([
      this.agentes.listar(),
      this.comandos.ultimosPorAgente('sincronizar_alunos'),
      this.comandos.ultimosPorAgente('sincronizar_alunos', 'concluido'),
    ]);
    const ultimoDe = new Map(ultimos.map((c) => [c.agenteId, c]));
    const concluidoDe = new Map(concluidos.map((c) => [c.agenteId, c]));
    return agentes
      .filter((agente) => !agente.revogadoEm)
      .map((agente) => {
        const ultimo = ultimoDe.get(agente.id);
        const concluido = concluidoDe.get(agente.id);
        return {
          agenteId: agente.id,
          agenteNome: agente.nome,
          ultima: ultimo
            ? {
                comandoId: ultimo.id,
                estado: this.estadoDaSincronizacao(ultimo),
                alunos: alunosDa(ultimo),
                motivo:
                  ultimo.status === 'falhou'
                    ? ((ultimo.resposta?.['erro'] as string | undefined) ?? null)
                    : null,
                solicitadaEm: ultimo.criadoEm,
                respondidaEm: ultimo.respondidoEm,
              }
            : null,
          ultimaConcluidaEm: concluido?.respondidoEm ?? null,
          alunosNaUltimaConcluida: alunosDa(concluido),
        };
      });
  }

  private estadoDaSincronizacao(comando: ComandoDoAgente): EstadoDaSincronizacao {
    switch (comando.status) {
      case 'concluido':
        return 'concluida';
      case 'falhou':
        return 'falhou';
      case 'expirado':
        return 'expirou';
      default:
        return comando.expiraEm.getTime() <= this.relogio.agora().getTime()
          ? 'expirou'
          : 'aguardando';
    }
  }

  private resultado(comando: ComandoDoAgente): ResultadoDoTeste {
    switch (comando.status) {
      case 'concluido':
        return {
          estado: 'ok',
          latenciaEmMs: Math.max(
            0,
            (comando.respondidoEm ?? comando.criadoEm).getTime() - comando.criadoEm.getTime(),
          ),
        };
      case 'falhou':
        return {
          estado: 'falhou',
          motivo: (comando.resposta?.['erro'] as string | undefined) ?? null,
        };
      case 'expirado':
        return { estado: 'expirou' };
      default:
        return comando.expiraEm.getTime() <= this.relogio.agora().getTime()
          ? { estado: 'expirou' }
          : { estado: 'aguardando' };
    }
  }

  /** Resposta do agente: ping vivo refresca o dispositivo; cadastro biométrico guarda a referência. */
  async responder(
    agente: AgenteDaCatraca,
    comandoId: string,
    resposta: RespostaDoAgente,
  ): Promise<void> {
    const agora = this.relogio.agora();
    const comando = await this.comandos.responder(
      comandoId,
      agente.id,
      resposta.ok ? 'concluido' : 'falhou',
      {
        ok: resposta.ok,
        erro: resposta.erro ?? null,
        referencia: resposta.referencia ?? null,
        alunos: resposta.alunos ?? null,
      },
      agora,
    );
    if (!comando) {
      throw new NaoEncontradoError('Comando');
    }
    if (comando.tipo === 'ping' && resposta.ok && comando.dispositivoId) {
      const dispositivo = await this.dispositivos.porId(comando.dispositivoId);
      if (dispositivo) {
        await this.servicoDeDispositivos.recuperar(dispositivo, agente.id, agora);
      }
    }
    if (comando.tipo === 'sincronizar_alunos' && resposta.ok) {
      await this.agentes.registrarSincronizacao(agente.id, agora);
    }
    if (comando.tipo === 'cadastrar_biometria') {
      await this.biometrias.concluir(comando.id, resposta.ok, resposta.referencia ?? null);
    }
  }
}

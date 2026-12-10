import { precisaDeCargaCompleta } from '../domain/cache';
import type { Leitura } from '../domain/modelos';
import { estimarDesvio } from '../domain/relogio';
import { AtendimentoDeLeituras, type ResultadoDoAtendimento } from './atendimento';
import { ExecutorDeComandos } from './comandos';
import { EnvioDaFila } from './envio-da-fila';
import {
  type Armazem,
  type Catraca,
  type Diario,
  ErroDaApi,
  type Relogio,
  type RespostaDoBatimento,
  type ServidorDoAgente,
  textoDoErro,
} from './portas';
import { SincronizacaoDoCache } from './sincronizacao-do-cache';

export const INTERVALO_DO_BATIMENTO_MS = 30_000;

export interface DependenciasDoAgente {
  armazem: Armazem;
  servidor: ServidorDoAgente;
  catraca: Catraca;
  relogio: Relogio;
  diario: Diario;
  versao: string;
  intervaloDaCargaCompletaMs?: number;
}

/**
 * O agente em funcionamento: atende a catraca o tempo todo e, a cada 30 s, envia o batimento, executa
 * os comandos, atualiza o cache e envia a fila. Sem conexão, só o atendimento continua.
 */
export class Agente {
  readonly atendimento: AtendimentoDeLeituras;
  readonly envio: EnvioDaFila;
  readonly cache: SincronizacaoDoCache;
  private readonly comandos: ExecutorDeComandos;
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private parado = false;
  private online: boolean | null = null;
  /** Ao subir, a primeira conexão refaz o cache inteiro. */
  private cargaInicialFeita = false;
  private atualizacaoEmAndamento: Promise<void> | null = null;
  private cicloAtual: Promise<void> = Promise.resolve();
  private readonly pendentes = new Set<Promise<void>>();

  constructor(private readonly dependencias: DependenciasDoAgente) {
    const { armazem, servidor, catraca, relogio, diario } = dependencias;
    this.envio = new EnvioDaFila(armazem, servidor, diario);
    this.cache = new SincronizacaoDoCache(armazem, servidor, catraca, relogio, diario);
    this.atendimento = new AtendimentoDeLeituras(armazem, catraca, relogio, diario, () =>
      this.cache.chaves(),
    );
    this.comandos = new ExecutorDeComandos(catraca, servidor, diario, undefined, async () => {
      const alunos = await this.cache.completa();
      this.cargaInicialFeita = true;
      this.devolverRecusados();
      return alunos;
    });
  }

  async iniciar(): Promise<void> {
    this.parado = false;
    this.devolverRecusados();
    this.dependencias.catraca.configurar(this.dependencias.armazem.dispositivos());
    await this.dependencias.catraca.iniciar(async (leitura) => {
      await this.atender(leitura);
    });
    await this.bater();
  }

  async atender(leitura: Leitura): Promise<ResultadoDoAtendimento> {
    const resultado = await this.atendimento.atender(leitura);
    // A catraca não espera a rede.
    this.emSegundoPlano('envio da fila', this.envio.enviar());
    return resultado;
  }

  async parar(): Promise<void> {
    this.parado = true;
    if (this.temporizador) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
    await this.dependencias.catraca.parar();
    // Quem chama fecha o armazém em seguida: nada pode ficar no meio do caminho.
    await this.cicloAtual;
    await this.aguardarTarefas();
  }

  async aguardarTarefas(): Promise<void> {
    while (this.pendentes.size > 0) {
      await Promise.all(this.pendentes);
    }
  }

  /** Um batimento e o trabalho que ele dispara; o próximo não espera cargas nem comandos demorados. */
  async ciclo(): Promise<void> {
    const batimento = await this.enviarBatimento();
    if (!batimento) {
      return;
    }
    // Antes dos comandos: um teste pode ser de um equipamento recém-cadastrado, que no batimento
    // seguinte já aparece como visto (e é adotado).
    await this.cache.dispositivos().catch((erro: unknown) =>
      this.dependencias.diario.aviso('Não atualizei a lista de equipamentos', {
        motivo: textoDoErro(erro),
      }),
    );
    for (const comando of batimento.comandos) {
      this.emSegundoPlano('comando', this.comandos.executar(comando));
    }
    // Uma carga demorada não acumula outra a cada batimento.
    this.atualizacaoEmAndamento ??= this.atualizarCache(batimento.versaoDoCache).finally(() => {
      this.atualizacaoEmAndamento = null;
    });
    this.emSegundoPlano('atualização do cache', this.atualizacaoEmAndamento);
    this.emSegundoPlano('envio da fila', this.envio.enviar());
  }

  private async bater(): Promise<void> {
    const inicio = Date.now();
    this.cicloAtual = this.ciclo().catch((erro: unknown) =>
      this.dependencias.diario.erro('Falha no ciclo do agente', { motivo: textoDoErro(erro) }),
    );
    await this.cicloAtual;
    if (!this.parado) {
      const espera = Math.max(0, INTERVALO_DO_BATIMENTO_MS - (Date.now() - inicio));
      this.temporizador = setTimeout(() => void this.bater(), espera);
    }
  }

  private async enviarBatimento(): Promise<RespostaDoBatimento | null> {
    const { armazem, servidor, catraca, relogio, diario, versao } = this.dependencias;
    const dispositivos = await catraca.estados();
    const enviadoEm = relogio.local();
    try {
      const resposta = await servidor.batimento({ versao, dispositivos });
      const desvio = estimarDesvio(resposta.recebidoEm, enviadoEm, relogio.local());
      if (desvio !== null && desvio !== armazem.desvioDoRelogio()) {
        armazem.guardarDesvioDoRelogio(desvio);
        if (desvio !== 0) {
          diario.aviso('O relógio deste computador difere do servidor; usando a correção', {
            milissegundos: desvio,
          });
        }
      }
      armazem.marcarCredencialRecusada(false);
      if (this.online !== true) {
        diario.info('Conectado ao servidor');
      }
      this.online = true;
      return resposta;
    } catch (erro) {
      if (erro instanceof ErroDaApi && erro.status === 401) {
        armazem.marcarCredencialRecusada(true);
        diario.erro('A API recusou a credencial (revogada ou trocada). Pareie o agente de novo.');
      } else if (this.online !== false) {
        diario.aviso('Sem conexão com o servidor; a catraca segue pelo cache local', {
          motivo: textoDoErro(erro),
        });
      }
      this.online = false;
      return null;
    }
  }

  private async atualizarCache(versaoNoServidor: number): Promise<void> {
    const { armazem, relogio, intervaloDaCargaCompletaMs } = this.dependencias;
    const completa =
      !this.cargaInicialFeita ||
      precisaDeCargaCompleta(
        armazem.ultimaCargaCompleta(),
        relogio.agora(),
        intervaloDaCargaCompletaMs,
      );
    if (completa) {
      await this.cache.completa();
      this.cargaInicialFeita = true;
      // O motivo de uma recusa pode ter passado (horário adiante, ajuste no servidor).
      this.devolverRecusados();
    } else if (versaoNoServidor > armazem.versaoDoCache()) {
      await this.cache.incremental();
    }
  }

  private devolverRecusados(): void {
    const devolvidos = this.dependencias.armazem.devolverRecusadosAFila();
    if (devolvidos > 0) {
      this.dependencias.diario.aviso('Acessos recusados voltaram à fila para nova tentativa', {
        devolvidos,
      });
    }
  }

  private emSegundoPlano(nome: string, tarefa: Promise<unknown>): void {
    const acompanhada: Promise<void> = tarefa
      .then(
        () => undefined,
        (erro: unknown) =>
          this.dependencias.diario.aviso(`Falha em: ${nome}`, { motivo: textoDoErro(erro) }),
      )
      .finally(() => this.pendentes.delete(acompanhada));
    this.pendentes.add(acompanhada);
  }
}

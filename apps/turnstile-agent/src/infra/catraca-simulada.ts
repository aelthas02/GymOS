import type { DirecaoDeAcesso } from '@gymos/shared-acesso';
import type {
  Catraca,
  EstadoDoDispositivo,
  PedidoDeCadastroBiometrico,
  PedidoDeRemocaoBiometrica,
  ResultadoDoTesteDaCatraca,
} from '../application/portas';
import type { Dispositivo, Leitura, TipoDeBiometria } from '../domain/modelos';

export interface ComandoNaCatraca {
  tipo: 'liberar' | 'negar';
  dispositivoId: string | null;
  direcao: DirecaoDeAcesso | null;
  mensagem: string;
}

export interface CadastroSimulado {
  alunoId: string;
  tipo: TipoDeBiometria;
  referencia: string;
}

/**
 * Equipamento de mentira, determinístico (ADR-010): para desenvolvimento, testes e demonstração. Os
 * equipamentos são os que o servidor cadastrou para o agente, todos ligados até serem desligados.
 */
export class CatracaSimulada implements Catraca {
  private equipamentos: readonly Dispositivo[] = [];
  private readonly desligados = new Set<string>();
  private aoLer: ((leitura: Leitura) => Promise<void>) | null = null;
  /** Os últimos comandos recebidos. */
  readonly comandos: ComandoNaCatraca[] = [];
  readonly cadastros = new Map<string, CadastroSimulado>();

  constructor(private readonly avisar: (comando: ComandoNaCatraca) => void = () => undefined) {}

  async iniciar(aoLer: (leitura: Leitura) => Promise<void>): Promise<void> {
    this.aoLer = aoLer;
  }

  async parar(): Promise<void> {
    this.aoLer = null;
  }

  configurar(dispositivos: readonly Dispositivo[]): void {
    this.equipamentos = dispositivos;
  }

  async estados(): Promise<EstadoDoDispositivo[]> {
    return this.equipamentos
      .slice(0, 100)
      .map(({ id }) => ({ id, online: !this.desligados.has(id) }));
  }

  async liberar(
    dispositivoId: string | null,
    direcao: DirecaoDeAcesso,
    mensagem: string,
  ): Promise<void> {
    this.exigirLigado(dispositivoId);
    this.anotar({ tipo: 'liberar', dispositivoId, direcao, mensagem });
  }

  async negar(dispositivoId: string | null, mensagem: string): Promise<void> {
    this.exigirLigado(dispositivoId);
    this.anotar({ tipo: 'negar', dispositivoId, direcao: null, mensagem });
  }

  async testar(dispositivoId: string | null): Promise<ResultadoDoTesteDaCatraca> {
    if (dispositivoId === null) {
      return { ok: true };
    }
    if (!this.equipamentos.some((d) => d.id === dispositivoId)) {
      return { ok: false, erro: 'Equipamento desconhecido pelo agente.' };
    }
    return this.desligados.has(dispositivoId)
      ? { ok: false, erro: 'O equipamento não respondeu.' }
      : { ok: true };
  }

  async cadastrarBiometria(pedido: PedidoDeCadastroBiometrico): Promise<{ referencia: string }> {
    this.exigirLigado(pedido.dispositivoId);
    const referencia = `sim:${pedido.tipo}:${pedido.alunoId}`;
    this.cadastros.set(referencia, { alunoId: pedido.alunoId, tipo: pedido.tipo, referencia });
    return { referencia };
  }

  async removerBiometria(pedido: PedidoDeRemocaoBiometrica): Promise<void> {
    for (const [referencia, cadastro] of this.cadastros) {
      if (cadastro.alunoId === pedido.alunoId && (!pedido.tipo || cadastro.tipo === pedido.tipo)) {
        this.cadastros.delete(referencia);
      }
    }
  }

  // ---------- Controles da simulação ----------

  listar(): readonly Dispositivo[] {
    return this.equipamentos;
  }

  ligar(dispositivoId: string, ligado: boolean): void {
    if (ligado) {
      this.desligados.delete(dispositivoId);
    } else {
      this.desligados.add(dispositivoId);
    }
  }

  async simularLeitura(leitura: Leitura): Promise<void> {
    if (!this.aoLer) {
      throw new Error('A catraca simulada não foi iniciada.');
    }
    await this.aoLer(leitura);
  }

  private exigirLigado(dispositivoId: string | null): void {
    if (dispositivoId !== null && this.desligados.has(dispositivoId)) {
      throw new Error('O equipamento simulado está desligado.');
    }
  }

  private anotar(comando: ComandoNaCatraca): void {
    this.comandos.push(comando);
    if (this.comandos.length > 100) {
      this.comandos.shift();
    }
    this.avisar(comando);
  }
}

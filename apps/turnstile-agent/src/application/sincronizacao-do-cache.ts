import type { AlunoDaPagina, PaginaDoCache } from '../domain/modelos';
import {
  type Armazem,
  type Catraca,
  type Diario,
  ErroDaApi,
  type Relogio,
  type ServidorDoAgente,
  textoDoErro,
} from './portas';

/** Baixa o cache de autorização: carga completa (substitui) ou só o que mudou desde a versão. */
export class SincronizacaoDoCache {
  private fila: Promise<void> = Promise.resolve();

  constructor(
    private readonly armazem: Armazem,
    private readonly servidor: ServidorDoAgente,
    private readonly catraca: Catraca,
    private readonly relogio: Relogio,
    private readonly diario: Diario,
  ) {}

  /** Devolve quantos alunos ficaram no cache (0 se o servidor não mandou página). */
  completa(): Promise<number> {
    return this.emSerie(() => this.carregarTudo());
  }

  incremental(): Promise<void> {
    return this.emSerie(() => this.carregarMudancas());
  }

  /** Os equipamentos que o servidor diz que este agente controla ou pode adotar. */
  async dispositivos(): Promise<void> {
    const dispositivos = await this.servidor.dispositivos();
    this.armazem.guardarDispositivos(dispositivos);
    this.catraca.configurar(dispositivos);
  }

  /** Só as chaves do QR, sem entrar na fila das cargas: a catraca está esperando. */
  async chaves(): Promise<void> {
    const recebidas = await this.servidor.chavesPublicas();
    this.armazem.guardarChaves(recebidas);
  }

  /** Uma carga por vez: uma incremental no meio de uma completa gravaria por cima dela. */
  private emSerie<T>(carga: () => Promise<T>): Promise<T> {
    const proxima = this.fila.then(carga);
    this.fila = proxima.then(
      () => undefined,
      () => undefined,
    );
    return proxima;
  }

  private async carregarTudo(): Promise<number> {
    const academia = await this.servidor.chavesPublicas();
    const inicio = this.relogio.agora();
    // Junta todas as páginas e aplica de uma vez: se a conexão cair no meio, o cache antigo continua.
    const alunos = new Map<string, AlunoDaPagina>();
    let ultima: PaginaDoCache | null = null;
    for await (const pagina of this.paginas(null)) {
      for (const aluno of pagina.alunos) {
        alunos.set(aluno.alunoId, aluno);
      }
      ultima = pagina;
    }
    if (!ultima) {
      return 0;
    }
    const removidos = this.armazem.aplicarCargaCompleta({
      academia,
      versao: ultima.versao,
      regras: ultima.regras,
      alunos: [...alunos.values()],
      feitaEm: inicio,
    });
    this.armazem.limparAntigos(inicio);
    await this.apagarDoEquipamento(removidos, alunos);
    this.diario.info('Carga completa do cache', { versao: ultima.versao, alunos: alunos.size });
    return [...alunos.values()].filter((aluno) => !aluno.removido).length;
  }

  private async carregarMudancas(): Promise<void> {
    for await (const pagina of this.paginas(this.armazem.versaoDoCache())) {
      const removidos = this.armazem.aplicarPagina(pagina);
      await this.apagarDoEquipamento(
        removidos,
        new Map(pagina.alunos.map((aluno) => [aluno.alunoId, aluno])),
      );
    }
  }

  private async *paginas(desde: number | null): AsyncGenerator<PaginaDoCache> {
    let cursor = desde;
    for (;;) {
      const pagina = await this.servidor.alunosAutorizados(cursor);
      yield pagina;
      if (!pagina.maisPaginas) {
        return;
      }
      if (pagina.versao <= (cursor ?? 0)) {
        throw new ErroDaApi(null, 'A paginação do cache não avançou.');
      }
      cursor = pagina.versao;
    }
  }

  /** LGPD: aluno excluído também some do equipamento, mesmo que o comando de remoção tenha vencido. */
  private async apagarDoEquipamento(
    removidos: readonly string[],
    recebidos: ReadonlyMap<string, AlunoDaPagina>,
  ): Promise<void> {
    for (const alunoId of removidos) {
      if (!recebidos.get(alunoId)?.removido) {
        continue;
      }
      try {
        await this.catraca.removerBiometria({
          alunoId,
          tipo: null,
          referencia: null,
          dispositivoId: null,
        });
      } catch (erro) {
        this.diario.erro('Não apaguei o aluno removido do equipamento', {
          alunoId,
          motivo: textoDoErro(erro),
        });
      }
    }
  }
}

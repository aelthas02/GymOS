import { execFile } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type {
  AreaDeEspera,
  EstadoDaAtualizacao,
  Instalacao,
  Saude,
} from '../application/atualizacao';
import type { PacoteAssinado } from '../domain/atualizacao';

export const EXECUTAVEL = 'gymos-agente.exe';
/** Cópia da última versão que funcionou: é ela que a tarefa de atualização executa. */
export const ATUALIZADOR = 'gymos-atualizador.exe';

const lerJson = <T>(caminho: string, limite = 64 * 1024): T | null => {
  try {
    return statSync(caminho).size > limite
      ? null
      : (JSON.parse(readFileSync(caminho, 'utf8')) as T);
  } catch {
    return null;
  }
};

/** Grava ao lado e renomeia: ninguém lê o arquivo pela metade. */
export function gravarInteiro(caminho: string, conteudo: string | Uint8Array): void {
  writeFileSync(`${caminho}.parcial`, conteudo);
  renameSync(`${caminho}.parcial`, caminho);
}

export class AreaDeEsperaEmDisco implements AreaDeEspera {
  private readonly manifesto: string;
  private readonly pacote: string;

  constructor(private readonly pasta: string) {
    this.manifesto = join(pasta, 'atualizacao.json');
    this.pacote = join(pasta, 'pacote.bin');
  }

  ler(): PacoteAssinado | null {
    return lerJson<PacoteAssinado>(this.manifesto);
  }

  lerPacote(limite: number): Uint8Array | null {
    try {
      return statSync(this.pacote).size > limite ? null : readFileSync(this.pacote);
    } catch {
      return null;
    }
  }

  /** O manifesto vai por último: é a presença dele que avisa o atualizador. */
  guardar(pacote: PacoteAssinado, conteudo: Uint8Array): void {
    mkdirSync(this.pasta, { recursive: true });
    rmSync(this.manifesto, { force: true });
    gravarInteiro(this.pacote, conteudo);
    gravarInteiro(this.manifesto, JSON.stringify(pacote));
  }

  limpar(): void {
    rmSync(this.manifesto, { force: true });
    rmSync(this.pacote, { force: true });
  }
}

export class InstalacaoEmDisco implements Instalacao {
  private readonly atual: string;
  private readonly novo: string;
  private readonly anterior: string;
  private readonly arquivoDoEstado: string;

  constructor(private readonly pasta: string) {
    this.atual = join(pasta, EXECUTAVEL);
    this.novo = `${this.atual}.novo`;
    this.anterior = `${this.atual}.anterior`;
    this.arquivoDoEstado = join(pasta, 'estado-da-atualizacao.json');
  }

  async versaoInstalada(): Promise<string> {
    const { stdout } = await promisify(execFile)(this.atual, ['versao'], {
      timeout: 30_000,
      windowsHide: true,
    });
    return stdout.trim();
  }

  estado(): EstadoDaAtualizacao {
    return (
      lerJson<EstadoDaAtualizacao>(this.arquivoDoEstado) ?? { emAndamento: null, reprovadas: [] }
    );
  }

  guardarEstado(estado: EstadoDaAtualizacao): void {
    gravarInteiro(this.arquivoDoEstado, JSON.stringify(estado));
  }

  preparar(conteudo: Uint8Array): void {
    writeFileSync(this.novo, conteudo, { mode: 0o755 });
  }

  trocar(): void {
    rmSync(this.anterior, { force: true });
    renameSync(this.atual, this.anterior);
    renameSync(this.novo, this.atual);
  }

  restaurar(): void {
    if (existsSync(this.anterior)) {
      rmSync(this.atual, { force: true });
      renameSync(this.anterior, this.atual);
    }
    rmSync(this.novo, { force: true });
  }

  confirmar(): void {
    const atualizador = join(this.pasta, ATUALIZADOR);
    const velho = `${atualizador}.velho`;
    try {
      rmSync(velho, { force: true });
    } catch {
      // Ainda em uso por uma execução anterior: o rename abaixo é quem decide.
    }
    // O Windows deixa renomear um executável em uso, mas não sobrescrever.
    if (existsSync(atualizador)) {
      renameSync(atualizador, velho);
    }
    copyFileSync(this.atual, atualizador);
  }
}

export const lerSaude = (caminho: string): Saude | null => lerJson<Saude>(caminho);

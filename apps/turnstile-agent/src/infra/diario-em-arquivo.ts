import { appendFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Diario } from '../application/portas';
import { mascararSegredos } from '../domain/seguranca';

// Log local: uma linha JSON por evento, com rotação por tamanho (`agente.log`, `.1` … `.5`).

export interface OpcoesDoDiario {
  tamanhoMaximo?: number;
  arquivosAntigos?: number;
  /** Espelho no terminal (desenvolvimento). */
  espelho?: (linha: string) => void;
}

export class DiarioEmArquivo implements Diario {
  private tamanho: number;
  private readonly tamanhoMaximo: number;
  private readonly arquivosAntigos: number;

  constructor(
    private readonly caminho: string,
    private readonly opcoes: OpcoesDoDiario = {},
  ) {
    this.tamanhoMaximo = opcoes.tamanhoMaximo ?? 5 * 1024 * 1024;
    this.arquivosAntigos = opcoes.arquivosAntigos ?? 5;
    mkdirSync(dirname(caminho), { recursive: true });
    this.tamanho = existsSync(caminho) ? statSync(caminho).size : 0;
  }

  info(mensagem: string, dados?: Record<string, unknown>): void {
    this.escrever('info', mensagem, dados);
  }

  aviso(mensagem: string, dados?: Record<string, unknown>): void {
    this.escrever('aviso', mensagem, dados);
  }

  erro(mensagem: string, dados?: Record<string, unknown>): void {
    this.escrever('erro', mensagem, dados);
  }

  private escrever(nivel: string, mensagem: string, dados?: Record<string, unknown>): void {
    const linha = mascararSegredos(
      JSON.stringify({ quando: new Date().toISOString(), nivel, mensagem, ...dados }),
    );
    this.opcoes.espelho?.(linha);
    // Disco cheio ou arquivo preso por outro programa não podem parar a catraca.
    try {
      const bytes = Buffer.byteLength(linha) + 1;
      if (this.tamanho > 0 && this.tamanho + bytes > this.tamanhoMaximo) {
        this.girar();
      }
      appendFileSync(this.caminho, `${linha}\n`);
      this.tamanho += bytes;
    } catch (erro) {
      this.opcoes.espelho?.(`Não gravei o log: ${String(erro)}`);
    }
  }

  private girar(): void {
    rmSync(`${this.caminho}.${this.arquivosAntigos}`, { force: true });
    for (let i = this.arquivosAntigos - 1; i >= 1; i--) {
      if (existsSync(`${this.caminho}.${i}`)) {
        renameSync(`${this.caminho}.${i}`, `${this.caminho}.${i + 1}`);
      }
    }
    renameSync(this.caminho, `${this.caminho}.1`);
    this.tamanho = 0;
  }
}

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export class AgenteJaEstaRodando extends Error {
  constructor() {
    super('Já há um agente rodando com esta pasta de dados.');
    this.name = 'AgenteJaEstaRodando';
  }
}

/**
 * Instância única: uma transação exclusiva aberta num SQLite à parte. O sistema a solta sozinho se o
 * processo cair, então não sobra trava órfã. Devolve como soltar.
 */
export function travarInstancia(caminho: string): () => void {
  mkdirSync(dirname(caminho), { recursive: true });
  const banco = new DatabaseSync(caminho);
  try {
    banco.exec('BEGIN EXCLUSIVE');
  } catch {
    banco.close();
    throw new AgenteJaEstaRodando();
  }
  return () => banco.close();
}

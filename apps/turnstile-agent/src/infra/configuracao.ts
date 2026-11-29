import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { INTERVALO_DA_CARGA_COMPLETA_MS } from '../domain/cache';

export interface ConfiguracaoDoAgente {
  /** Usado só no pareamento; depois vale o endereço guardado com a credencial. */
  apiUrl: string | null;
  /** `x-tenant`, só em desenvolvimento. */
  tenant: string | null;
  pastaDeDados: string;
  intervaloDaCargaCompletaMs: number;
}

export interface Caminhos {
  banco: string;
  trava: string;
  saude: string;
  espera: string;
  credencial: string;
  log: string;
}

function pastaPadrao(ambiente: NodeJS.ProcessEnv, plataforma: NodeJS.Platform): string {
  const local = ambiente['LOCALAPPDATA'];
  return plataforma === 'win32' && local
    ? join(local, 'GymOS', 'agente')
    : join(homedir(), '.gymos', 'agente');
}

/** A do serviço instalado: é do computador todo, não de um usuário. */
export const pastaDoServico = (ambiente: NodeJS.ProcessEnv): string =>
  resolve(
    ambiente['GYMOS_AGENTE_DADOS'] ||
      join(ambiente['ProgramData'] || 'C:\\ProgramData', 'GymOS', 'agente'),
  );

export function lerConfiguracao(
  ambiente: NodeJS.ProcessEnv,
  plataforma: NodeJS.Platform = process.platform,
): ConfiguracaoDoAgente {
  const catraca = ambiente['GYMOS_AGENTE_CATRACA'] || 'simulada';
  if (catraca !== 'simulada') {
    throw new RangeError(
      `Catraca "${catraca}" não suportada: por enquanto só a "simulada" (ADR-010).`,
    );
  }
  const minutos = Number(ambiente['GYMOS_AGENTE_CARGA_COMPLETA_MIN'] || 0);
  return {
    apiUrl: ambiente['GYMOS_AGENTE_API_URL'] || null,
    tenant: ambiente['GYMOS_AGENTE_TENANT'] || null,
    pastaDeDados: resolve(ambiente['GYMOS_AGENTE_DADOS'] || pastaPadrao(ambiente, plataforma)),
    intervaloDaCargaCompletaMs:
      Number.isFinite(minutos) && minutos > 0 ? minutos * 60_000 : INTERVALO_DA_CARGA_COMPLETA_MS,
  };
}

export const caminhosDosDados = (pasta: string): Caminhos => ({
  banco: join(pasta, 'agente.db'),
  trava: join(pasta, 'trava.db'),
  saude: join(pasta, 'saude.json'),
  espera: join(pasta, 'atualizacao'),
  credencial: join(pasta, 'credencial.json'),
  log: join(pasta, 'log', 'agente.log'),
});

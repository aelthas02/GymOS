import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, win32 } from 'node:path';
import type { ControleDoServico } from '../application/atualizacao';
import { ATUALIZADOR, EXECUTAVEL } from './atualizacao-em-disco';

// O serviço do Windows (T24b). Um .exe comum não fala com o gerenciador de serviços: quem faz isso é o
// WinSW (GymOSAgente.exe + .xml, na mesma pasta), que reinicia o agente quando ele cai.

export const NOME_DO_SERVICO = 'GymOSAgente';
/** Conta virtual própria: sem senha, sem privilégios, e o DPAPI dela é só deste serviço. */
export const CONTA_DO_SERVICO = `NT SERVICE\\${NOME_DO_SERVICO}`;
export const NOME_DA_TAREFA = 'GymOS - Atualizacao do agente';

export interface Saida {
  codigo: number;
  texto: string;
}

export type Executar = (programa: string, argumentos: readonly string[]) => Promise<Saida>;

export const executarPrograma: Executar = (programa, argumentos) =>
  new Promise((resolver) => {
    execFile(programa, [...argumentos], { windowsHide: true, timeout: 90_000 }, (erro, out, err) =>
      resolver({
        codigo: erro ? (typeof erro.code === 'number' ? erro.code : 1) : 0,
        texto: `${out}${err}`.trim(),
      }),
    );
  });

// Caminhos completos: nada plantado no PATH ou na pasta atual roda como administrador.
const doSistema = (...partes: string[]): string =>
  win32.join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', ...partes);

const powershell = (executar: Executar, comando: string): Promise<Saida> =>
  executar(doSistema('WindowsPowerShell', 'v1.0', 'powershell.exe'), [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    `$ErrorActionPreference = 'Stop'; ${comando}`,
  ]);

async function exigir(passo: string, saida: Promise<Saida>): Promise<void> {
  const { codigo, texto } = await saida;
  if (codigo !== 0) {
    throw new Error(`Falha ao ${passo} (código ${codigo}): ${texto.slice(0, 400)}`);
  }
}

export class ControleDoServicoWindows implements ControleDoServico {
  constructor(private readonly executar: Executar = executarPrograma) {}

  async parar(): Promise<void> {
    await exigir(
      'parar o serviço',
      powershell(
        this.executar,
        `Stop-Service -Name ${NOME_DO_SERVICO} -Force; (Get-Service ${NOME_DO_SERVICO}).WaitForStatus('Stopped', '00:00:45')`,
      ),
    );
  }

  async iniciar(): Promise<void> {
    await exigir(
      'iniciar o serviço',
      powershell(this.executar, `Start-Service -Name ${NOME_DO_SERVICO}`),
    );
  }

  async rodando(): Promise<boolean> {
    const { texto } = await powershell(this.executar, `(Get-Service ${NOME_DO_SERVICO}).Status`);
    return texto === 'Running';
  }

  async existe(): Promise<boolean> {
    return (await this.executar(doSistema('sc.exe'), ['query', NOME_DO_SERVICO])).codigo === 0;
  }
}

export interface PastasDoServico {
  instalacao: string;
  dados: string;
}

/**
 * A pasta de dados guarda credencial, nomes e fila: só o sistema, os administradores e a conta do
 * serviço entram. Em ProgramData qualquer usuário cria pastas, então nada que já exista é de confiança.
 */
async function protegerPastaDeDados(dados: string, executar: Executar): Promise<void> {
  mkdirSync(dados, { recursive: true });
  const icacls = (...argumentos: string[]) =>
    exigir('proteger a pasta de dados', executar(doSistema('icacls.exe'), argumentos));
  for (const pasta of [dirname(dados), dados]) {
    if (lstatSync(pasta).isSymbolicLink()) {
      throw new Error(`${pasta} é um atalho para outro lugar. Apague-o e instale de novo.`);
    }
    // SIDs em vez de nomes: os grupos mudam de nome conforme o idioma do Windows.
    await icacls(pasta, '/setowner', '*S-1-5-32-544', '/L');
  }
  await icacls(dados, '/reset', '/T', '/L');
  await icacls(
    dados,
    '/inheritance:r',
    '/grant:r',
    '*S-1-5-18:(OI)(CI)F',
    '*S-1-5-32-544:(OI)(CI)F',
    `${CONTA_DO_SERVICO}:(OI)(CI)M`,
  );
}

/** Registra o serviço e a tarefa de atualização. Roda como administrador, com os arquivos copiados. */
export async function instalarServico(
  pastas: PastasDoServico,
  executar: Executar = executarPrograma,
): Promise<void> {
  const controle = new ControleDoServicoWindows(executar);
  const wrapper = join(pastas.instalacao, `${NOME_DO_SERVICO}.exe`);
  if (!existsSync(wrapper)) {
    throw new Error(`Falta ${wrapper}. Rode o instalador.`);
  }
  // Reinstalação: o que sobrou de uma atualização antiga não vale para os arquivos novos.
  for (const sobra of ['estado-da-atualizacao.json', `${EXECUTAVEL}.anterior`]) {
    rmSync(join(pastas.instalacao, sobra), { force: true });
  }
  const atualizador = join(pastas.instalacao, ATUALIZADOR);
  copyFileSync(join(pastas.instalacao, EXECUTAVEL), atualizador);
  if (!(await controle.existe())) {
    await exigir('registrar o serviço', executar(wrapper, ['install']));
  }
  await exigir(
    'definir a conta do serviço',
    executar(doSistema('sc.exe'), ['config', NOME_DO_SERVICO, 'obj=', CONTA_DO_SERVICO]),
  );
  await protegerPastaDeDados(pastas.dados, executar);
  // Um pedido deixado ali antes de a pasta ser trancada parearia o agente com o servidor de outro.
  for (const plantado of ['pareamento-pedido.json', 'pareamento-resposta.json']) {
    rmSync(join(pastas.dados, plantado), { recursive: true, force: true });
  }
  await exigir(
    'agendar a atualização',
    executar(doSistema('schtasks.exe'), [
      '/Create',
      '/F',
      '/TN',
      NOME_DA_TAREFA,
      '/TR',
      `"${atualizador}" aplicar-atualizacao`,
      '/SC',
      'MINUTE',
      '/MO',
      '15',
      '/RU',
      'SYSTEM',
    ]),
  );
  await controle.iniciar();
}

/** Remove o serviço, a tarefa e a pasta de dados (credencial, cache e fila). */
export async function desinstalarServico(
  pastas: PastasDoServico,
  executar: Executar = executarPrograma,
): Promise<void> {
  const controle = new ControleDoServicoWindows(executar);
  const tarefa = (...argumentos: string[]) => executar(doSistema('schtasks.exe'), argumentos);
  // A tarefa pode nem existir (instalação pela metade): o resultado não importa.
  await tarefa('/End', '/TN', NOME_DA_TAREFA);
  await tarefa('/Delete', '/F', '/TN', NOME_DA_TAREFA);
  if (await controle.existe()) {
    await controle.parar();
    await exigir(
      'remover o serviço',
      executar(join(pastas.instalacao, `${NOME_DO_SERVICO}.exe`), ['uninstall']),
    );
  }
  rmSync(pastas.dados, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  for (const sobra of [
    ATUALIZADOR,
    `${ATUALIZADOR}.velho`,
    `${EXECUTAVEL}.anterior`,
    `${EXECUTAVEL}.novo`,
    'estado-da-atualizacao.json',
    'log',
  ]) {
    rmSync(join(pastas.instalacao, sobra), { recursive: true, force: true });
  }
}

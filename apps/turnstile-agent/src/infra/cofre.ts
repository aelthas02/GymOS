import { spawn } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { CofreDeCredencial, Identidade } from '../application/portas';

// A credencial do agente em repouso. No Windows (o computador da recepção) é cifrada pela DPAPI: só a
// mesma conta, na mesma máquina, decifra. Em outros sistemas (desenvolvimento) vale a permissão do
// arquivo (0600). O segredo nunca vai na linha de comando, que outros processos enxergam.

export interface Protetor {
  readonly nome: string;
  proteger(texto: string): Promise<string>;
  revelar(protegido: string): Promise<string>;
}

const ENTROPIA = 'gymos-agente-da-catraca';

const script = (operacao: 'Protect' | 'Unprotect'): string => `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Security
$entrada = [Convert]::FromBase64String([Console]::In.ReadLine())
$entropia = [Text.Encoding]::UTF8.GetBytes('${ENTROPIA}')
$escopo = [Security.Cryptography.DataProtectionScope]::CurrentUser
$saida = [Security.Cryptography.ProtectedData]::${operacao}($entrada, $entropia, $escopo)
[Console]::Out.Write([Convert]::ToBase64String($saida))
`;

function powershell(operacao: 'Protect' | 'Unprotect', base64: string): Promise<string> {
  const raiz = process.env['SystemRoot'] ?? 'C:\\Windows';
  return new Promise((resolver, rejeitar) => {
    // Caminho completo: um powershell.exe plantado na pasta atual ou no PATH não recebe o segredo.
    const processo = spawn(
      `${raiz}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`,
      [
        '-NoProfile',
        '-NonInteractive',
        '-EncodedCommand',
        Buffer.from(script(operacao), 'utf16le').toString('base64'),
      ],
      { windowsHide: true, timeout: 30_000 },
    );
    let saida = '';
    processo.stdout.on('data', (parte: Buffer) => (saida += parte.toString()));
    processo.stderr.resume();
    processo.on('error', rejeitar);
    processo.on('close', (codigo) => {
      if (codigo === 0 && saida.length > 0) {
        resolver(saida.trim());
      } else {
        rejeitar(new Error(`A proteção de dados do Windows falhou (código ${codigo}).`));
      }
    });
    processo.stdin.end(`${base64}\n`);
  });
}

export const protetorDpapi: Protetor = {
  nome: 'dpapi',
  proteger: (texto) => powershell('Protect', Buffer.from(texto).toString('base64')),
  revelar: async (protegido) =>
    Buffer.from(await powershell('Unprotect', protegido), 'base64').toString('utf8'),
};

/** Sem cifra própria: quem protege é a permissão 0600 do arquivo. */
export const protetorPorPermissao: Protetor = {
  nome: 'permissao-de-arquivo',
  proteger: async (texto) => Buffer.from(texto).toString('base64'),
  revelar: async (protegido) => Buffer.from(protegido, 'base64').toString('utf8'),
};

export const protetorDoSistema = (plataforma: NodeJS.Platform = process.platform): Protetor =>
  plataforma === 'win32' ? protetorDpapi : protetorPorPermissao;

export class CofreEmArquivo implements CofreDeCredencial {
  constructor(
    private readonly caminho: string,
    private readonly protetor: Protetor = protetorDoSistema(),
  ) {}

  async conferir(): Promise<void> {
    const prova = 'prova';
    if ((await this.protetor.revelar(await this.protetor.proteger(prova))) !== prova) {
      throw new Error('A proteção da credencial não devolve o que guardou.');
    }
    mkdirSync(dirname(this.caminho), { recursive: true, mode: 0o700 });
  }

  async ler(): Promise<Identidade | null> {
    let conteudo: string;
    try {
      conteudo = readFileSync(this.caminho, 'utf8');
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw erro;
    }
    const { protecao, dados } = JSON.parse(conteudo) as { protecao: string; dados: string };
    if (protecao !== this.protetor.nome) {
      throw new Error('A credencial foi guardada com outra proteção. Pareie o agente de novo.');
    }
    return JSON.parse(await this.protetor.revelar(dados)) as Identidade;
  }

  async gravar(identidade: Identidade): Promise<void> {
    const dados = await this.protetor.proteger(JSON.stringify(identidade));
    mkdirSync(dirname(this.caminho), { recursive: true, mode: 0o700 });
    // Grava ao lado e renomeia: uma queda no meio não deixa a credencial pela metade.
    const provisorio = `${this.caminho}.novo`;
    writeFileSync(provisorio, JSON.stringify({ protecao: this.protetor.nome, dados }), {
      mode: 0o600,
    });
    chmodSync(provisorio, 0o600);
    renameSync(provisorio, this.caminho);
  }
}

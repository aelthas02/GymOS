// Empacota o agente da catraca para Windows (T24b). Antes: `pnpm nx build turnstile-agent`.
//
//   node tools/agente/empacotar.mjs [--saida dist/agente] [--versao X.Y.Z] [--instalador]
//
// Gera gymos-agente.exe (SEA do Node, com a chave pública embutida), atualizacao.json (manifesto
// assinado) e versao.json. Com --instalador, baixa o WinSW (conferido por SHA-256) e compila o Inno
// Setup (`iscc`, ou o caminho em ISCC).
//
// A chave privada Ed25519 (PEM) vem SÓ de AGENTE_CHAVE_DE_ASSINATURA: segredo do CI, ou uma chave
// descartável gerada na hora do teste. Nunca é gravada em disco nem entra no repositório.
import { execFileSync } from 'node:child_process';
import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const WINSW = {
  url: 'https://github.com/winsw/winsw/releases/download/v2.12.0/WinSW-x64.exe',
  sha256: '05b82d46ad331cc16bdc00de5c6332c1ef818df8ceefcd49c726553209b3a0da',
};

const raiz = resolve(import.meta.dirname, '../..');
const { values } = parseArgs({
  options: {
    saida: { type: 'string', default: 'dist/agente' },
    versao: { type: 'string' },
    instalador: { type: 'boolean' },
  },
});

if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw new Error('O executável do agente é gerado no Windows x64 (o SEA copia o node.exe local).');
}
const pem = process.env.AGENTE_CHAVE_DE_ASSINATURA;
if (!pem) {
  throw new Error('Defina AGENTE_CHAVE_DE_ASSINATURA (docs/runbooks/agente-catraca.md).');
}
const chavePrivada = createPrivateKey(pem);
if (chavePrivada.asymmetricKeyType !== 'ed25519') {
  throw new Error('A chave de assinatura precisa ser Ed25519.');
}

const versao =
  values.versao ??
  JSON.parse(readFileSync(join(raiz, 'apps/turnstile-agent/package.json'), 'utf8')).version;
if (!/^\d+\.\d+\.\d+$/.test(versao)) {
  throw new Error(`Versão inválida: ${versao}`);
}

const saida = resolve(raiz, values.saida);
const trabalho = join(saida, '.trabalho');
mkdirSync(trabalho, { recursive: true });

const arquivoDaVersao = join(trabalho, 'versao.txt');
const arquivoDaChave = join(trabalho, 'chave-publica.pem');
writeFileSync(arquivoDaVersao, versao);
writeFileSync(
  arquivoDaChave,
  createPublicKey(chavePrivada).export({ type: 'spki', format: 'pem' }),
);

const executavel = join(saida, 'gymos-agente.exe');
const configuracao = join(trabalho, 'sea.json');
writeFileSync(
  configuracao,
  JSON.stringify({
    main: join(raiz, 'dist/apps/turnstile-agent/main.js'),
    output: executavel,
    disableExperimentalSEAWarning: true,
    assets: { versao: arquivoDaVersao, 'chave-publica': arquivoDaChave },
  }),
);
const ambienteSemOSegredo = { ...process.env };
delete ambienteSemOSegredo.AGENTE_CHAVE_DE_ASSINATURA;
execFileSync(process.execPath, ['--build-sea', configuracao], {
  stdio: 'inherit',
  env: ambienteSemOSegredo,
});

const conteudo = readFileSync(executavel);
const manifesto = JSON.stringify({
  produto: 'gymos-agente-da-catraca',
  plataforma: 'win32-x64',
  versao,
  tamanho: statSync(executavel).size,
  sha256: createHash('sha256').update(conteudo).digest('hex'),
});
writeFileSync(
  join(saida, 'atualizacao.json'),
  JSON.stringify({
    manifesto,
    assinatura: sign(null, Buffer.from(manifesto, 'utf8'), chavePrivada).toString('base64'),
  }),
);
writeFileSync(join(saida, 'versao.json'), JSON.stringify({ versao }));

if (values.instalador) {
  const winsw = join(trabalho, 'GymOSAgente.exe');
  const resposta = await fetch(WINSW.url, { signal: AbortSignal.timeout(300_000) });
  if (!resposta.ok) {
    throw new Error(`Não baixei o WinSW (${resposta.status}).`);
  }
  const bytes = Buffer.from(await resposta.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== WINSW.sha256) {
    throw new Error('O WinSW baixado não confere com o SHA-256 fixado.');
  }
  writeFileSync(winsw, bytes);
  copyFileSync(join(raiz, 'tools/agente/GymOSAgente.xml'), join(trabalho, 'GymOSAgente.xml'));
  execFileSync(
    process.env.ISCC || 'iscc',
    [
      `/DVersao=${versao}`,
      `/DExecutavel=${executavel}`,
      `/DPastaDoServico=${trabalho}`,
      `/O${saida}`,
      join(raiz, 'tools/agente/instalador.iss'),
    ],
    { stdio: 'inherit', env: ambienteSemOSegredo },
  );
}

rmSync(trabalho, { recursive: true, force: true });
console.log(`Agente ${versao} em ${saida}`);

// Gera os pacotes de `testar-instalacao.ps1` com chaves DESCARTÁVEIS, que só existem na memória deste
// processo: n (com instalador), n1 (versão seguinte), outra (outra chave) e quebrada (bem assinada,
// mas o programa não é o agente e não sobe).
//   node tools/agente/preparar-teste.mjs <pasta> [--sem-instalador]
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const raiz = resolve(import.meta.dirname, '../..');
const destino = resolve(process.argv[2] ?? 'dist/agente-teste');
const comInstalador = !process.argv.includes('--sem-instalador');
const novaChave = () =>
  generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' });
const chave = novaChave();

function empacotar(nome, versao, pem, extras = []) {
  execFileSync(
    process.execPath,
    [
      join(raiz, 'tools/agente/empacotar.mjs'),
      '--saida',
      join(destino, nome),
      '--versao',
      versao,
      ...extras,
    ],
    { stdio: 'inherit', env: { ...process.env, AGENTE_CHAVE_DE_ASSINATURA: pem } },
  );
}

empacotar('n', '1.0.0', chave, comInstalador ? ['--instalador'] : []);
empacotar('n1', '1.0.1', chave);
empacotar('outra', '1.0.2', novaChave());

const quebrada = join(destino, 'quebrada');
mkdirSync(quebrada, { recursive: true });
const programa = join(quebrada, 'gymos-agente.exe');
copyFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'where.exe'), programa);
const conteudo = readFileSync(programa);
const manifesto = JSON.stringify({
  produto: 'gymos-agente-da-catraca',
  plataforma: 'win32-x64',
  versao: '1.0.3',
  tamanho: conteudo.length,
  sha256: createHash('sha256').update(conteudo).digest('hex'),
});
writeFileSync(
  join(quebrada, 'atualizacao.json'),
  JSON.stringify({
    manifesto,
    assinatura: sign(null, Buffer.from(manifesto), chave).toString('base64'),
  }),
);

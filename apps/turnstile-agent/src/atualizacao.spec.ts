import { createHash, generateKeyPairSync, type KeyObject, sign } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { aplicarAtualizacao, type EstadoDaAtualizacao } from './application/atualizacao';
import { desinstalarServico, instalarServico } from './infra/servico-windows';

// Os quatro casos do T24b, porque a atualização é a porta de entrada na rede da academia. As chaves
// são geradas na hora e só existem na memória.

const par = generateKeyPairSync('ed25519');
const publica = par.publicKey.export({ type: 'spki', format: 'pem' }) as string;
const conteudo = Buffer.from('executável novo');

function pacote(chave: KeyObject = par.privateKey, versao = '1.0.1') {
  const manifesto = JSON.stringify({
    produto: 'gymos-agente-da-catraca',
    plataforma: 'win32-x64',
    versao,
    tamanho: conteudo.length,
    sha256: createHash('sha256').update(conteudo).digest('hex'),
  });
  return { manifesto, assinatura: sign(null, Buffer.from(manifesto), chave).toString('base64') };
}

function montar(assinado: ReturnType<typeof pacote>, opcoes: { sobe?: boolean } = {}) {
  let versao = '1.0.0';
  let relogio = 0;
  let rodando = true;
  let estado: EstadoDaAtualizacao = { emAndamento: null, reprovadas: [] };
  const passos: string[] = [];
  const dependencias = {
    area: { ler: () => assinado, lerPacote: () => conteudo },
    instalacao: {
      versaoInstalada: async () => versao,
      estado: () => estado,
      guardarEstado: (novo: EstadoDaAtualizacao) => void (estado = novo),
      preparar: () => void passos.push('preparar'),
      trocar: () => void (versao = '1.0.1'),
      restaurar: () => void (versao = '1.0.0'),
      confirmar: () => void passos.push('confirmar'),
    },
    servico: {
      parar: async () => void (rodando = false),
      iniciar: async () => void (rodando = true),
      rodando: async () => rodando,
    },
    saude: () =>
      (opcoes.sobe ?? true) && versao === '1.0.1'
        ? { versao, pid: 7, desde: new Date(relogio).toISOString() }
        : null,
    chavePublica: publica,
    diario: { info: () => undefined, aviso: () => undefined, erro: () => undefined },
    agora: () => relogio,
    esperar: async (ms: number) => void (relogio += ms),
  };
  return {
    dependencias,
    passos,
    versao: () => versao,
    estado: () => estado,
    rodando: () => rodando,
  };
}

describe('atualização assinada', () => {
  it.each([
    ['sem assinatura', { ...pacote(), assinatura: '' }],
    ['assinado com outra chave', pacote(generateKeyPairSync('ed25519').privateKey)],
    [
      'com o manifesto adulterado',
      { ...pacote(), manifesto: pacote(par.privateKey, '9.9.9').manifesto },
    ],
  ])('recusa pacote %s sem tocar no agente', async (_caso, assinado) => {
    const cenario = montar(assinado);
    const resultado = await aplicarAtualizacao(cenario.dependencias);
    expect(resultado.situacao).toBe('recusada');
    expect(cenario.passos).toEqual([]);
    expect(cenario.versao()).toBe('1.0.0');
  });

  it('não rebaixa a versão, mesmo com assinatura válida', async () => {
    const cenario = montar(pacote(par.privateKey, '0.9.0'));
    expect((await aplicarAtualizacao(cenario.dependencias)).situacao).toBe('nada');
    expect(cenario.passos).toEqual([]);
  });

  it('aplica o pacote válido da versão seguinte', async () => {
    const cenario = montar(pacote());
    expect(await aplicarAtualizacao(cenario.dependencias)).toEqual({
      situacao: 'atualizada',
      versao: '1.0.1',
    });
    expect(cenario.passos).toEqual(['preparar', 'confirmar']);
  });

  it('volta à anterior quando a nova não sobe em 60 s, e não tenta de novo', async () => {
    const cenario = montar(pacote(), { sobe: false });
    expect((await aplicarAtualizacao(cenario.dependencias)).situacao).toBe('revertida');
    expect(cenario.versao()).toBe('1.0.0');
    expect(cenario.rodando()).toBe(true);
    expect(cenario.estado()).toEqual({ emAndamento: null, reprovadas: ['1.0.1'] });
    expect((await aplicarAtualizacao(cenario.dependencias)).situacao).toBe('nada');
  });
});

it('o instalador registra o serviço e a desinstalação o remove junto com a credencial', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'gymos-servico-'));
  const pastas = { instalacao: join(raiz, 'programa'), dados: join(raiz, 'GymOS', 'agente') };
  mkdirSync(pastas.instalacao);
  for (const nome of ['gymos-agente.exe', 'GymOSAgente.exe']) {
    writeFileSync(join(pastas.instalacao, nome), nome);
  }
  const comandos: string[] = [];
  let registrado = false;
  const executar = async (programa: string, argumentos: readonly string[]) => {
    const comando = `${programa.split(/[\\/]/).pop()} ${argumentos.join(' ')}`;
    comandos.push(comando);
    if (comando.endsWith(' install')) registrado = true;
    if (comando.endsWith(' uninstall')) registrado = false;
    const consulta = comando.startsWith('sc.exe query');
    return { codigo: consulta && !registrado ? 1060 : 0, texto: '' };
  };

  await instalarServico(pastas, executar);
  expect(registrado).toBe(true);
  expect(comandos).toContain('sc.exe config GymOSAgente obj= NT SERVICE\\GymOSAgente');
  expect(comandos.some((c) => c.includes('/RU SYSTEM'))).toBe(true);

  writeFileSync(join(pastas.dados, 'credencial.json'), '{}');
  await desinstalarServico(pastas, executar);
  expect(registrado).toBe(false);
  expect(comandos.some((c) => c.startsWith('schtasks.exe /Delete'))).toBe(true);
  expect(existsSync(pastas.dados)).toBe(false);
  rmSync(raiz, { recursive: true, force: true });
});

import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CONFIGURACAO_DE_ACESSO_PADRAO,
  avaliarAcesso,
  emitirQr,
  gerarParDeChavesDoQr,
  type PassagemLiberada,
} from '@gymos/shared-acesso';
import { AtendimentoDeLeituras } from './application/atendimento';
import { ExecutorDeComandos } from './application/comandos';
import { EnvioDaFila } from './application/envio-da-fila';
import { CodigoDePareamentoRecusado, parear } from './application/pareamento';
import { ErroDaApi, type ServidorDoAgente } from './application/portas';
import { decidirLeitura } from './domain/decisao';
import type { AlunoEmCache, Leitura, RegistroDeAcesso } from './domain/modelos';
import { ArmazemSqlite } from './infra/armazem-sqlite';
import { CatracaSimulada } from './infra/catraca-simulada';

// Só o que tem risco alto (QR offline, fila e pareamento), com SQLite de verdade. A cobertura do
// domínio fica para a etapa própria (desvios, "Testes").

const AGORA = new Date('2026-11-19T10:00:00-03:00');
const ACADEMIA = randomUUID();
const CHAVE = randomUUID();
const par = gerarParDeChavesDoQr();

const aluno = (dados: Partial<AlunoEmCache> = {}): AlunoEmCache => ({
  alunoId: randomUUID(),
  nome: 'Aluna de teste',
  contrato: 'ativo',
  diasDeAtraso: 0,
  planoNome: 'Mensal',
  modalidadesDoPlano: ['Musculação'],
  acessosPorSemana: null,
  ...dados,
});

const emDia = aluno();
const bloqueada = aluno({ contrato: 'tolerancia', diasDeAtraso: 6 });

function popular(armazem: ArmazemSqlite, alunos = [emDia, bloqueada]): void {
  armazem.aplicarCargaCompleta({
    academia: { tenantId: ACADEMIA, chaves: { [CHAVE]: par.chavePublica } },
    versao: 1,
    regras: CONFIGURACAO_DE_ACESSO_PADRAO,
    alunos: alunos.map((a) => ({ ...a, removido: false })),
    feitaEm: AGORA,
  });
}

function montar(armazem: ArmazemSqlite) {
  const catraca = new CatracaSimulada();
  const mudo = { info: () => undefined, aviso: () => undefined, erro: () => undefined };
  const atendimento = new AtendimentoDeLeituras(
    armazem,
    catraca,
    { agora: () => AGORA, local: () => AGORA },
    mudo,
    async () => undefined,
  );
  return { catraca, atendimento, mudo };
}

const face = (alunoId: string | null): Leitura => ({
  metodo: 'facial',
  alunoId,
  direcao: 'entrada',
  dispositivoId: null,
});
const comQr = (token: string): Leitura => ({
  metodo: 'qr_code',
  token,
  direcao: 'entrada',
  dispositivoId: null,
});
const qr = (mudancas: Partial<Parameters<typeof emitirQr>[0]> = {}): string =>
  emitirQr({
    chavePrivada: par.chavePrivada,
    chaveId: CHAVE,
    tenantId: ACADEMIA,
    alunoId: emDia.alunoId,
    agora: AGORA,
    ...mudancas,
  }).token;

/** A API de mentira deduplica por `idDeOrigem`, como a real. */
function servidorFalso() {
  const gravados = new Map<string, RegistroDeAcesso>();
  const estado = { falha: null as null | 'rede' | 'resposta_perdida' | 'portal' | 401 };
  let recusar: (registro: RegistroDeAcesso) => boolean = () => false;
  const servidor = {
    async enviarAcessos(registros: readonly RegistroDeAcesso[]) {
      if (estado.falha === 'rede') throw new ErroDaApi(null, 'sem conexão');
      if (estado.falha === 401) throw new ErroDaApi(401, 'revogada');
      if (estado.falha === 'portal') return { gravados: 0, repetidos: 0 };
      if (registros.some(recusar)) throw new ErroDaApi(400, 'registro ruim');
      let novos = 0;
      for (const registro of registros) {
        if (!gravados.has(registro.idDeOrigem)) {
          gravados.set(registro.idDeOrigem, registro);
          novos += 1;
        }
      }
      if (estado.falha === 'resposta_perdida') throw new ErroDaApi(null, 'caiu');
      return { gravados: novos, repetidos: registros.length - novos };
    },
  } as unknown as ServidorDoAgente;
  return { servidor, gravados, estado, recusando: (f: typeof recusar) => (recusar = f) };
}

describe('Agente da catraca offline', () => {
  let armazem: ArmazemSqlite;
  beforeEach(() => {
    armazem = new ArmazemSqlite(':memory:');
    popular(armazem);
  });
  afterEach(() => armazem.fechar());

  it('sem internet libera quem está no cache e nega o bloqueado, guardando os dois', async () => {
    const { atendimento, catraca } = montar(armazem);
    await atendimento.atender(face(emDia.alunoId));
    await atendimento.atender(face(bloqueada.alunoId));
    expect(catraca.comandos.map((c) => [c.tipo, c.mensagem])).toEqual([
      ['liberar', 'Acesso liberado'],
      ['negar', 'Mensalidade em atraso'],
    ]);
    expect(armazem.pendentes(ACADEMIA, 10)).toHaveLength(2);
  });

  it('QR vale uma vez; de outra chave, outra academia, vencido ou adulterado é negado', async () => {
    const { atendimento } = montar(armazem);
    const token = qr();
    const primeiro = await atendimento.atender(comQr(token));
    const repetido = await atendimento.atender(comQr(token));
    expect(primeiro.liberado).toBe(true);
    expect(primeiro.registro?.qrNonce).toBeTruthy();
    expect(repetido.registro).toMatchObject({
      motivo: 'qr_ja_usado',
      alunoId: emDia.alunoId,
      qrNonce: null,
    });

    const [cabeca, kid, carga, assinatura] = qr().split('.');
    const adulterado = `${cabeca}.${kid}.${carga}.${assinatura?.startsWith('A') ? 'B' : 'A'}${assinatura?.slice(1)}`;
    const recusados: [string, string][] = [
      [qr({ chavePrivada: gerarParDeChavesDoQr().chavePrivada }), 'qr_invalido'],
      [qr({ tenantId: randomUUID() }), 'qr_invalido'],
      [qr({ chaveId: randomUUID() }), 'qr_invalido'],
      [qr({ agora: new Date(AGORA.getTime() - 61_000) }), 'qr_expirado'],
      [qr({ agora: new Date(AGORA.getTime() + 6_000) }), 'qr_invalido'],
      [adulterado, 'qr_invalido'],
    ];
    for (const [ruim, motivo] of recusados) {
      const resultado = await atendimento.atender(comQr(ruim));
      expect(resultado.registro).toMatchObject({ motivo, alunoId: null, qrNonce: null });
    }
  });

  it('o QR usado continua usado depois de o agente reiniciar', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'agente-'));
    try {
      const token = qr();
      const antes = new ArmazemSqlite(join(pasta, 'agente.db'));
      popular(antes);
      await montar(antes).atendimento.atender(comQr(token));
      antes.fechar();
      const depois = new ArmazemSqlite(join(pasta, 'agente.db'));
      const resultado = await montar(depois).atendimento.atender(comQr(token));
      expect(resultado.registro?.motivo).toBe('qr_ja_usado');
      depois.fechar();
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });

  it('se não dá para gravar, a entrada não abre e o QR não é consumido', async () => {
    const { atendimento } = montar(armazem);
    const token = qr();
    const falha = vi.spyOn(armazem, 'enfileirar').mockImplementationOnce(() => {
      throw new Error('disco cheio');
    });
    const semDisco = await atendimento.atender(comQr(token));
    falha.mockRestore();
    expect(semDisco.liberado).toBe(false);
    expect(armazem.pendentes(ACADEMIA, 10)).toHaveLength(0);
    expect((await atendimento.atender(comQr(token))).liberado).toBe(true);
  });

  it('duas leituras simultâneas do mesmo aluno liberam só uma', async () => {
    const { atendimento } = montar(armazem);
    const resultados = await Promise.all([
      atendimento.atender(face(emDia.alunoId)),
      atendimento.atender(face(emDia.alunoId)),
    ]);
    expect(resultados.map((r) => r.mensagem)).toEqual(['Acesso liberado', 'Anti-passback']);
  });

  it('50 acessos chegam uma vez cada, mesmo com portal, resposta perdida e nova tentativa', async () => {
    const { atendimento, mudo } = montar(armazem);
    for (let i = 0; i < 50; i++) await atendimento.atender(face(null));
    const api = servidorFalso();
    const envio = new EnvioDaFila(armazem, api.servidor, mudo);
    for (const falha of ['rede', 'portal', 'resposta_perdida'] as const) {
      api.estado.falha = falha;
      expect((await envio.enviar()).completo).toBe(false);
      expect(armazem.situacao().naFila).toBe(50);
    }
    api.estado.falha = null;
    expect(await envio.enviar()).toEqual({ enviados: 50, recusados: 0, completo: true });
    expect(api.gravados.size).toBe(50);
    expect(armazem.situacao().naFila).toBe(0);
  });

  it('um acesso recusado pela API é isolado sem travar os outros nem se perder', async () => {
    const { atendimento, mudo } = montar(armazem);
    for (let i = 0; i < 20; i++) await atendimento.atender(face(null));
    const ruim = armazem.pendentes(ACADEMIA, 20)[7]?.registro.idDeOrigem;
    const api = servidorFalso();
    api.recusando((registro) => registro.idDeOrigem === ruim);
    expect(await new EnvioDaFila(armazem, api.servidor, mudo).enviar()).toEqual({
      enviados: 19,
      recusados: 1,
      completo: true,
    });
    expect(armazem.situacao()).toMatchObject({ naFila: 0, recusados: 1 });
    expect(armazem.devolverRecusadosAFila()).toBe(1);
  });

  it('credencial recusada guarda a fila e fecha a entrada; a fila não vai a outra academia', async () => {
    const { atendimento, mudo } = montar(armazem);
    await atendimento.atender(face(null));
    const api = servidorFalso();
    api.estado.falha = 401;
    await new EnvioDaFila(armazem, api.servidor, mudo).enviar();
    expect(armazem.situacao()).toMatchObject({ naFila: 1, credencialRecusada: true });
    expect((await atendimento.atender(face(emDia.alunoId))).liberado).toBe(false);

    armazem.esquecerAcademia();
    expect(armazem.credencialRecusada()).toBe(false);
    expect(armazem.aluno(emDia.alunoId)).toBeNull();
    expect(armazem.pendentes(randomUUID(), 10)).toHaveLength(0);
    expect(armazem.pendentes(ACADEMIA, 10)).toHaveLength(1);
  });

  it('o cadastro biométrico vai ao equipamento e só a referência volta ao servidor', async () => {
    const { catraca, mudo } = montar(armazem);
    const respondido: unknown[] = [];
    const servidor = {
      responderComando: async (...argumentos: unknown[]) => void respondido.push(argumentos[1]),
    } as unknown as ServidorDoAgente;
    const comandos = new ExecutorDeComandos(catraca, servidor, mudo);
    const cadastrar = {
      id: 'c1',
      tipo: 'cadastrar_biometria',
      dispositivoId: null,
      dados: { alunoId: emDia.alunoId, nome: 'Aluna', tipo: 'facial' },
    };
    await comandos.executar(cadastrar);
    vi.spyOn(catraca, 'cadastrarBiometria').mockResolvedValueOnce({ referencia: 'x'.repeat(201) });
    await comandos.executar(cadastrar);
    await comandos.executar({ id: 'c2', tipo: 'ping', dispositivoId: null, dados: {} });
    await comandos.executar({ ...cadastrar, id: 'c3', tipo: 'remover_biometria' });
    expect(respondido).toEqual([
      { ok: true, referencia: `sim:facial:${emDia.alunoId}` },
      { ok: false, erro: 'O equipamento devolveu uma referência inválida.' },
      { ok: true },
      { ok: true },
    ]);
    expect(catraca.cadastros.size).toBe(0);
  });

  it('código de pareamento inválido não grava credencial', async () => {
    const gravar = vi.fn();
    await expect(
      parear(
        {
          codigo: 'ABC-234',
          nome: 'PC',
          versao: '0',
          apiUrl: 'http://localhost:3000',
          tenant: null,
        },
        {
          servidor: { trocarCodigo: () => Promise.reject(new ErroDaApi(400, 'inválido')) },
          cofre: { conferir: async () => undefined, ler: async () => null, gravar },
          armazem,
        },
      ),
    ).rejects.toBeInstanceOf(CodigoDePareamentoRecusado);
    expect(gravar).not.toHaveBeenCalled();
    expect(armazem.aluno(emDia.alunoId)).not.toBeNull();
  });

  it('decide como o servidor na tabela de casos do T23a', () => {
    const entrada = (iso: string): PassagemLiberada => ({
      direcao: 'entrada',
      registradoEm: new Date(`${iso}-03:00`),
    });
    const casos: [Partial<AlunoEmCache>, PassagemLiberada[], string | null][] = [
      [{}, [], null],
      [{ contrato: 'tolerancia', diasDeAtraso: 5 }, [], null],
      [{ contrato: 'tolerancia', diasDeAtraso: 6 }, [], null],
      [{ contrato: 'encerrado' }, [], null],
      [{ contrato: 'trancado' }, [], null],
      [{ contrato: null }, [], null],
      [{}, [entrada('2026-11-19T07:00:00')], null],
      [
        { acessosPorSemana: 2 },
        [entrada('2026-11-16T07:00:00'), entrada('2026-11-17T07:00:00')],
        null,
      ],
      [{}, [], 'Lutas'],
    ];
    for (const [dados, passagens, modalidade] of casos) {
      const quem = aluno(dados);
      const noAgente = decidirLeitura(
        { ...face(quem.alunoId), modalidade },
        {
          academia: { tenantId: ACADEMIA, chaves: {} },
          regras: CONFIGURACAO_DE_ACESSO_PADRAO,
          aluno: () => quem,
          passagens: () => passagens,
          nonces: armazem.nonces,
        },
        AGORA,
      ).decisao;
      expect(noAgente).toEqual(
        avaliarAcesso({
          ...quem,
          direcao: 'entrada',
          instante: AGORA,
          modalidade,
          passagens,
          configuracao: CONFIGURACAO_DE_ACESSO_PADRAO,
        }),
      );
    }
  });

  it('na carga completa quem falta uma vez fica, na segunda sai; o removido sai na hora', () => {
    popular(armazem, [emDia]);
    expect(armazem.aluno(bloqueada.alunoId)).not.toBeNull();
    popular(armazem, [emDia]);
    expect(armazem.aluno(bloqueada.alunoId)).toBeNull();
    const removidos = armazem.aplicarPagina({
      versao: 9,
      maisPaginas: false,
      regras: CONFIGURACAO_DE_ACESSO_PADRAO,
      alunos: [{ ...emDia, removido: true }],
    });
    expect(removidos).toEqual([emDia.alunoId]);
    expect(armazem.versaoDoCache()).toBe(9);
  });
});

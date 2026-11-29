import { hostname } from 'node:os';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { Agente } from '../application/agente';
import { parear } from '../application/pareamento';
import { textoDoErro } from '../application/portas';
import { validarUrlDaApi } from '../domain/seguranca';
import { ArmazemSqlite } from '../infra/armazem-sqlite';
import { CatracaSimulada } from '../infra/catraca-simulada';
import { CofreEmArquivo } from '../infra/cofre';
import { caminhosDosDados, lerConfiguracao } from '../infra/configuracao';
import { DiarioEmArquivo } from '../infra/diario-em-arquivo';
import { RelogioCorrigido } from '../infra/relogio-corrigido';
import { ServidorHttp, TrocaDeCodigoHttp } from '../infra/servidor-http';
import { AJUDA, abrirConsole } from './console-da-simulacao';

export const VERSAO_DO_AGENTE = '0.1.0';

const USO = `Agente da catraca do GymOS ${VERSAO_DO_AGENTE}

  parear [código] [--nome "PC da recepção"] [--api <url>] [--tenant <slug>]
  iniciar
  status

Variáveis: GYMOS_AGENTE_API_URL, GYMOS_AGENTE_TENANT (só dev), GYMOS_AGENTE_DADOS,
GYMOS_AGENTE_CATRACA (simulada) e GYMOS_AGENTE_CARGA_COMPLETA_MIN.`;

const escrever = (texto: string): void => {
  process.stdout.write(`${texto}\n`);
};

export async function executarCli(argumentos: readonly string[]): Promise<number> {
  const { positionals, values } = parseArgs({
    args: [...argumentos],
    allowPositionals: true,
    options: { nome: { type: 'string' }, api: { type: 'string' }, tenant: { type: 'string' } },
  });
  const [comando, codigoInformado] = positionals;
  const configuracao = lerConfiguracao(process.env);
  const caminhos = caminhosDosDados(configuracao.pastaDeDados);
  const cofre = new CofreEmArquivo(caminhos.credencial);

  if (comando === 'parear') {
    const apiUrl = values.api ?? configuracao.apiUrl;
    if (!apiUrl) {
      escrever('Informe o endereço da API em --api ou GYMOS_AGENTE_API_URL.');
      return 1;
    }
    const tenant = values.tenant ?? configuracao.tenant;
    const codigo = codigoInformado ?? (await perguntar('Código de pareamento: '));
    const armazem = new ArmazemSqlite(caminhos.banco);
    try {
      const { agenteId } = await parear(
        {
          codigo,
          nome: values.nome ?? hostname().slice(0, 80),
          versao: VERSAO_DO_AGENTE,
          apiUrl,
          tenant,
        },
        {
          servidor: new TrocaDeCodigoHttp({ apiUrl: validarUrlDaApi(apiUrl), tenant }),
          cofre,
          armazem,
        },
      );
      escrever(`Agente pareado (${agenteId}). Reinicie o agente se ele já estiver rodando.`);
      return 0;
    } finally {
      armazem.fechar();
    }
  }

  if (comando === 'status') {
    const armazem = new ArmazemSqlite(caminhos.banco);
    try {
      const identidade = await cofre.ler();
      escrever(
        JSON.stringify(
          {
            pareado: identidade !== null,
            apiUrl: identidade?.apiUrl ?? null,
            agenteId: identidade?.agenteId ?? null,
            pastaDeDados: configuracao.pastaDeDados,
            ...armazem.situacao(),
          },
          null,
          2,
        ),
      );
      return 0;
    } finally {
      armazem.fechar();
    }
  }

  if (comando === 'iniciar') {
    const identidade = await cofre.ler();
    if (!identidade) {
      escrever('O agente ainda não foi pareado: rode "parear".');
      return 1;
    }
    validarUrlDaApi(identidade.apiUrl);
    const armazem = new ArmazemSqlite(caminhos.banco);
    const diario = new DiarioEmArquivo(caminhos.log, { espelho: escrever });
    const catraca = new CatracaSimulada((c) =>
      escrever(`>> catraca: ${c.tipo === 'liberar' ? 'LIBERA' : 'NEGA'} - ${c.mensagem}`),
    );
    const agente = new Agente({
      armazem,
      servidor: new ServidorHttp(identidade),
      catraca,
      relogio: new RelogioCorrigido(() => armazem.desvioDoRelogio()),
      diario,
      versao: VERSAO_DO_AGENTE,
      intervaloDaCargaCompletaMs: configuracao.intervaloDaCargaCompletaMs,
    });
    await new Promise<void>((encerrar, falhar) => {
      const fechar = abrirConsole({ catraca, armazem, escrever }, () => encerrar());
      const sinal = () => {
        fechar();
        encerrar();
      };
      process.once('SIGINT', sinal);
      process.once('SIGTERM', sinal);
      diario.info('Agente iniciado', { versao: VERSAO_DO_AGENTE, agenteId: identidade.agenteId });
      escrever(AJUDA);
      agente.iniciar().catch((erro: unknown) => {
        diario.erro('O agente não iniciou', { motivo: textoDoErro(erro) });
        falhar(erro);
      });
    });
    await agente.parar();
    diario.info('Agente encerrado');
    armazem.fechar();
    return 0;
  }

  escrever(USO);
  return comando ? 1 : 0;
}

async function perguntar(pergunta: string): Promise<string> {
  const leitor = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await leitor.question(pergunta);
  } finally {
    leitor.close();
  }
}

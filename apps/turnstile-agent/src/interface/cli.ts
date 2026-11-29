import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { Agente } from '../application/agente';
import { parear } from '../application/pareamento';
import { textoDoErro } from '../application/portas';
import { validarUrlDaApi } from '../domain/seguranca';
import { ArmazemSqlite } from '../infra/armazem-sqlite';
import { CatracaSimulada } from '../infra/catraca-simulada';
import { CofreEmArquivo } from '../infra/cofre';
import { CaixaDePareamentoEmDisco } from '../infra/caixa-de-pareamento';
import { caminhosDosDados, lerConfiguracao, pastaDoServico } from '../infra/configuracao';
import { DiarioEmArquivo } from '../infra/diario-em-arquivo';
import { VERSAO_DO_AGENTE } from '../infra/embutidos';
import { RelogioCorrigido } from '../infra/relogio-corrigido';
import { desinstalarServico, instalarServico } from '../infra/servico-windows';
import { ServidorHttp, TrocaDeCodigoHttp } from '../infra/servidor-http';
import { travarInstancia } from '../infra/trava';
import { AJUDA, abrirConsole } from './console-da-simulacao';
import { rodarAtualizador, rodarServico } from './servico';

/** O serviço responde ao pedido em poucos segundos; a folga cobre uma API lenta. */
const ESPERA_PELO_SERVICO_MS = 90_000;

const USO = `Agente da catraca do GymOS ${VERSAO_DO_AGENTE}

  parear [código] [--nome "PC da recepção"] [--api <url>] [--tenant <slug>]
  iniciar
  status
  versao

No computador da recepção, com o agente instalado (como administrador):
  parear [código] --servico [--api <url>] [--aguardar]
  instalar | desinstalar          (o instalador chama)
  servico | aplicar-atualizacao   (o Windows chama)

Variáveis: GYMOS_AGENTE_API_URL, GYMOS_AGENTE_TENANT (só dev), GYMOS_AGENTE_DADOS,
GYMOS_AGENTE_CATRACA (simulada) e GYMOS_AGENTE_CARGA_COMPLETA_MIN.`;

const escrever = (texto: string): void => {
  process.stdout.write(`${texto}\n`);
};

export async function executarCli(argumentos: readonly string[]): Promise<number> {
  const { positionals, values } = parseArgs({
    args: [...argumentos],
    allowPositionals: true,
    options: {
      nome: { type: 'string' },
      api: { type: 'string' },
      tenant: { type: 'string' },
      servico: { type: 'boolean' },
      aguardar: { type: 'boolean' },
    },
  });
  const [comando, codigoInformado] = positionals;
  const configuracao = lerConfiguracao(process.env);
  const caminhos = caminhosDosDados(configuracao.pastaDeDados);
  const cofre = new CofreEmArquivo(caminhos.credencial);

  if (comando === 'versao') {
    escrever(VERSAO_DO_AGENTE);
    return 0;
  }

  // As pastas do agente instalado: o executável diz onde ele está.
  const pastas = { instalacao: dirname(process.execPath), dados: pastaDoServico(process.env) };

  if (comando === 'instalar' || comando === 'desinstalar') {
    await (comando === 'instalar' ? instalarServico(pastas) : desinstalarServico(pastas));
    escrever(comando === 'instalar' ? 'Serviço instalado.' : 'Serviço e credencial removidos.');
    return 0;
  }

  if (comando === 'servico') {
    const parada = new AbortController();
    for (const sinal of ['SIGINT', 'SIGTERM', 'SIGBREAK'] as const) {
      process.once(sinal, () => parada.abort());
    }
    await rodarServico(pastas.dados, configuracao.intervaloDaCargaCompletaMs, parada.signal);
    return 0;
  }

  if (comando === 'aplicar-atualizacao') {
    const resultado = await rodarAtualizador(pastas);
    escrever(JSON.stringify(resultado));
    return resultado.situacao === 'recusada' || resultado.situacao === 'revertida' ? 1 : 0;
  }

  if (comando === 'parear' && values.servico) {
    try {
      return await parearPeloServico(pastas.dados, {
        codigo: codigoInformado ?? (await perguntar('Código de pareamento: ')),
        apiUrl: values.api ?? (await perguntar('Endereço da academia (https://...): ')).trim(),
        tenant: values.tenant ?? configuracao.tenant,
        nome: values.nome ?? hostname().slice(0, 80),
      });
    } catch (erro) {
      escrever(textoDoErro(erro));
      return 1;
    } finally {
      if (values.aguardar) {
        await perguntar('Aperte Enter para fechar.');
      }
    }
  }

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
    const soltar = travarInstancia(caminhos.trava);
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
    soltar();
    return 0;
  }

  escrever(USO);
  return comando ? 1 : 0;
}

async function parearPeloServico(
  dados: string,
  pedido: { codigo: string; apiUrl: string; tenant: string | null; nome: string },
): Promise<number> {
  validarUrlDaApi(pedido.apiUrl);
  const caixa = new CaixaDePareamentoEmDisco(dados);
  const id = randomUUID();
  try {
    caixa.pedir({ id, ...pedido });
  } catch (erro) {
    escrever(`Não gravei o pedido. Abra como administrador. (${textoDoErro(erro)})`);
    return 1;
  }
  const limite = Date.now() + ESPERA_PELO_SERVICO_MS;
  while (Date.now() < limite) {
    await new Promise((resolver) => setTimeout(resolver, 1_000));
    const resposta = caixa.resposta(id);
    if (resposta) {
      escrever(resposta.mensagem);
      return resposta.ok ? 0 : 1;
    }
  }
  caixa.desistir();
  escrever('O serviço do agente não respondeu. Confira se ele está rodando.');
  return 1;
}

async function perguntar(pergunta: string): Promise<string> {
  const leitor = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await leitor.question(pergunta);
  } finally {
    leitor.close();
  }
}

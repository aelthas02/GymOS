import { join } from 'node:path';
import { Agente } from '../application/agente';
import { aplicarAtualizacao, baixarAtualizacao } from '../application/atualizacao';
import { parear } from '../application/pareamento';
import type { CaixaDePareamento } from '../application/pedido-de-pareamento';
import {
  type CofreDeCredencial,
  type Diario,
  type Identidade,
  textoDoErro,
} from '../application/portas';
import { validarUrlDaApi } from '../domain/seguranca';
import { ArmazemSqlite } from '../infra/armazem-sqlite';
import {
  AreaDeEsperaEmDisco,
  gravarInteiro,
  InstalacaoEmDisco,
  lerSaude,
} from '../infra/atualizacao-em-disco';
import { CaixaDePareamentoEmDisco } from '../infra/caixa-de-pareamento';
import { CatracaSimulada } from '../infra/catraca-simulada';
import { CofreEmArquivo } from '../infra/cofre';
import { caminhosDosDados } from '../infra/configuracao';
import { DiarioEmArquivo } from '../infra/diario-em-arquivo';
import { CHAVE_PUBLICA_DE_ATUALIZACAO, VERSAO_DO_AGENTE } from '../infra/embutidos';
import { RelogioCorrigido } from '../infra/relogio-corrigido';
import { ControleDoServicoWindows } from '../infra/servico-windows';
import { ServidorHttp, TrocaDeCodigoHttp } from '../infra/servidor-http';
import { travarInstancia } from '../infra/trava';

const INTERVALO_DA_CAIXA_MS = 2_000;
const INTERVALO_DA_BUSCA_DE_ATUALIZACAO_MS = 60 * 60_000;

const dormir = (milissegundos: number, sinal?: AbortSignal): Promise<void> =>
  new Promise((resolver) => {
    if (sinal?.aborted) {
      resolver();
      return;
    }
    const terminar = () => {
      clearTimeout(temporizador);
      sinal?.removeEventListener('abort', terminar);
      resolver();
    };
    const temporizador = setTimeout(terminar, milissegundos);
    sinal?.addEventListener('abort', terminar);
  });

async function atenderPedido(
  caixa: CaixaDePareamento,
  cofre: CofreDeCredencial,
  armazem: ArmazemSqlite,
  diario: Diario,
): Promise<void> {
  const pedido = caixa.retirarPedido();
  if (!pedido) {
    return;
  }
  try {
    const { agenteId } = await parear(
      { ...pedido, versao: VERSAO_DO_AGENTE },
      {
        servidor: new TrocaDeCodigoHttp({
          apiUrl: validarUrlDaApi(pedido.apiUrl),
          tenant: pedido.tenant,
        }),
        cofre,
        armazem,
      },
    );
    diario.info('Agente pareado', { agenteId });
    caixa.responder({ id: pedido.id, ok: true, mensagem: `Agente pareado (${agenteId}).` });
  } catch (erro) {
    diario.aviso('O pareamento falhou', { motivo: textoDoErro(erro) });
    caixa.responder({ id: pedido.id, ok: false, mensagem: textoDoErro(erro) });
  }
}

/**
 * O agente como serviço: sem terminal. Sem pareamento, espera um pedido; um pedido novo reinicia o
 * agente por dentro, já com a credencial nova. De hora em hora procura atualização.
 */
export async function rodarServico(
  pastaDeDados: string,
  intervaloDaCargaCompletaMs: number,
  sinal: AbortSignal,
): Promise<void> {
  const caminhos = caminhosDosDados(pastaDeDados);
  const soltar = travarInstancia(caminhos.trava);
  const diario = new DiarioEmArquivo(caminhos.log);
  const cofre = new CofreEmArquivo(caminhos.credencial);
  const caixa = new CaixaDePareamentoEmDisco(pastaDeDados);
  const armazem = new ArmazemSqlite(caminhos.banco);
  // É o que diz ao atualizador que esta versão subiu.
  const declararNoAr = () =>
    gravarInteiro(
      caminhos.saude,
      JSON.stringify({
        versao: VERSAO_DO_AGENTE,
        pid: process.pid,
        desde: new Date().toISOString(),
      }),
    );
  try {
    diario.info('Serviço iniciado', { versao: VERSAO_DO_AGENTE });
    let declarado = false;
    while (!sinal.aborted) {
      await atenderPedido(caixa, cofre, armazem, diario);
      const identidade = await cofre.ler();
      if (!identidade) {
        if (!declarado) {
          declararNoAr();
          declarado = true;
          diario.info('Aguardando o pareamento');
        }
        await dormir(INTERVALO_DA_CAIXA_MS, sinal);
        continue;
      }
      const agente = montarAgente(identidade, armazem, diario, intervaloDaCargaCompletaMs);
      await agente.iniciar();
      declararNoAr();
      declarado = true;
      let proximaBusca = 0;
      let buscando = false;
      while (!sinal.aborted && !caixa.temPedido()) {
        if (!buscando && Date.now() >= proximaBusca) {
          proximaBusca = Date.now() + INTERVALO_DA_BUSCA_DE_ATUALIZACAO_MS;
          buscando = true;
          // O download não segura a parada: o que ficar pela metade é refeito depois.
          void baixarAtualizacao({
            servidor: new ServidorHttp(identidade),
            area: new AreaDeEsperaEmDisco(caminhos.espera),
            chavePublica: CHAVE_PUBLICA_DE_ATUALIZACAO,
            versaoAtual: VERSAO_DO_AGENTE,
            diario,
          })
            .catch((erro: unknown) =>
              diario.aviso('Não busquei a atualização', { motivo: textoDoErro(erro) }),
            )
            .finally(() => (buscando = false));
        }
        await dormir(INTERVALO_DA_CAIXA_MS, sinal);
      }
      await agente.parar();
    }
    diario.info('Serviço encerrado');
  } finally {
    armazem.fechar();
    soltar();
  }
}

function montarAgente(
  identidade: Identidade,
  armazem: ArmazemSqlite,
  diario: Diario,
  intervaloDaCargaCompletaMs: number,
): Agente {
  validarUrlDaApi(identidade.apiUrl);
  return new Agente({
    armazem,
    servidor: new ServidorHttp(identidade),
    catraca: new CatracaSimulada(() => undefined),
    relogio: new RelogioCorrigido(() => armazem.desvioDoRelogio()),
    diario,
    versao: VERSAO_DO_AGENTE,
    intervaloDaCargaCompletaMs,
  });
}

/** A execução da tarefa agendada (conta SYSTEM). */
export function rodarAtualizador(pastas: { instalacao: string; dados: string }) {
  const caminhos = caminhosDosDados(pastas.dados);
  return aplicarAtualizacao({
    area: new AreaDeEsperaEmDisco(caminhos.espera),
    instalacao: new InstalacaoEmDisco(pastas.instalacao),
    servico: new ControleDoServicoWindows(),
    saude: () => lerSaude(caminhos.saude),
    chavePublica: CHAVE_PUBLICA_DE_ATUALIZACAO,
    // O log fica na instalação: a conta do sistema não grava na pasta que o serviço controla.
    diario: new DiarioEmArquivo(join(pastas.instalacao, 'log', 'atualizador.log')),
    agora: () => Date.now(),
    esperar: (milissegundos) => dormir(milissegundos),
  });
}

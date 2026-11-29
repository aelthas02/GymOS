import { validarConfiguracaoDeAcesso } from '@gymos/shared-acesso';
import { z } from 'zod';
import type { ServidorDeAtualizacoes } from '../application/atualizacao';
import {
  ErroDaApi,
  type Identidade,
  type RespostaAoComando,
  type RespostaDoBatimento,
  type ServidorDoAgente,
  type TrocaDeCodigo,
  textoDoErro,
} from '../application/portas';
import type { PacoteAssinado } from '../domain/atualizacao';
import type { RespostaDoEnvio } from '../domain/fila';
import type {
  ChavesDaAcademia,
  Dispositivo,
  PaginaDoCache,
  RegistroDeAcesso,
} from '../domain/modelos';

// Cliente das rotas `/api/agente/*` (T23b). Toda resposta é conferida: um portal de Wi-Fi que
// responde 200 com outra coisa não pode apagar o cache nem a fila.

const TEMPO_LIMITE_MS = 10_000;
/** O executável tem perto de 100 MB, e a internet da academia pode ser lenta. */
const TEMPO_LIMITE_DO_PACOTE_MS = 30 * 60_000;

const contagem = z.number().int().nonnegative();

const CREDENCIAL = z.object({
  agenteId: z.string().min(1),
  credencial: z.string().startsWith('ga1.'),
});

const BATIMENTO = z.object({
  recebidoEm: z.iso.datetime({ offset: true }),
  versaoDoCache: contagem,
  comandos: z.array(
    z.object({
      id: z.string().min(1),
      tipo: z.string(),
      dispositivoId: z.string().nullable(),
      dados: z.record(z.string(), z.unknown()),
    }),
  ),
});

const REGRAS = z
  .object({
    bloqueioPorAtrasoDias: z.number().int().nullable(),
    abertura: z.string(),
    fechamento: z.string(),
    limitePorDia: z.number().int().nullable(),
    antiPassback: z.boolean(),
  })
  .refine((regras) => validarConfiguracaoDeAcesso(regras) === null, 'Regras inválidas.');

const PAGINA = z.object({
  versao: contagem,
  maisPaginas: z.boolean(),
  regras: REGRAS,
  alunos: z.array(
    z.object({
      alunoId: z.string().min(1),
      removido: z.boolean(),
      nome: z.string().nullable(),
      contrato: z.enum(['ativo', 'tolerancia', 'encerrado', 'trancado']).nullable(),
      diasDeAtraso: contagem,
      planoNome: z.string().nullable(),
      modalidadesDoPlano: z.array(z.string()),
      acessosPorSemana: contagem.nullable(),
    }),
  ),
});

const CHAVES = z.object({
  tenantId: z.uuid(),
  chaves: z.record(z.string(), z.string()),
});

const DISPOSITIVOS = z.object({
  itens: z.array(
    z.object({
      id: z.string().min(1),
      nome: z.string(),
      tipo: z.string(),
      local: z.string(),
      metodos: z.array(z.string()),
      unidadeId: z.string().nullable(),
    }),
  ),
});

const ENVIO = z.object({ gravados: contagem, repetidos: contagem });

const ATUALIZACAO = z.object({
  atualizacao: z.object({ manifesto: z.string(), assinatura: z.string() }).nullable(),
});

export interface DestinoDaApi {
  apiUrl: string;
  /** Cabeçalho `x-tenant` (só desenvolvimento). */
  tenant: string | null;
}

interface Pedido {
  metodo: 'GET' | 'POST';
  caminho: string;
  corpo?: unknown;
  tempoLimiteMs?: number;
}

async function pedir(
  destino: DestinoDaApi,
  pedido: Pedido,
  credencial: string | null,
): Promise<Response> {
  const cabecalhos: Record<string, string> = { accept: 'application/json' };
  if (destino.tenant) {
    cabecalhos['x-tenant'] = destino.tenant;
  }
  if (credencial) {
    cabecalhos['authorization'] = `Bearer ${credencial}`;
  }
  if (pedido.corpo !== undefined) {
    cabecalhos['content-type'] = 'application/json';
  }
  let resposta: Response;
  try {
    resposta = await fetch(`${destino.apiUrl}/api/agente/${pedido.caminho}`, {
      method: pedido.metodo,
      headers: cabecalhos,
      body: pedido.corpo === undefined ? undefined : JSON.stringify(pedido.corpo),
      // Um redirecionamento é portal de login ou endereço errado: a credencial não o segue.
      redirect: 'error',
      signal: AbortSignal.timeout(pedido.tempoLimiteMs ?? TEMPO_LIMITE_MS),
    });
  } catch (erro) {
    const causa = erro instanceof Error && erro.cause ? ` (${textoDoErro(erro.cause)})` : '';
    throw new ErroDaApi(null, `Sem resposta da API: ${textoDoErro(erro)}${causa}`);
  }
  if (!resposta.ok) {
    const corpo = await resposta.text().catch(() => '');
    throw new ErroDaApi(
      resposta.status,
      `A API respondeu ${resposta.status} em ${pedido.caminho}: ${corpo.slice(0, 300)}`,
    );
  }
  return resposta;
}

async function ler<T>(resposta: Response, formato: z.ZodType<T>): Promise<T> {
  try {
    return formato.parse(await resposta.json());
  } catch (erro) {
    throw new ErroDaApi(null, `Resposta inesperada da API: ${textoDoErro(erro).slice(0, 300)}`);
  }
}

/** A única chamada sem credencial: o código digitado vira a credencial do agente. */
export class TrocaDeCodigoHttp implements TrocaDeCodigo {
  constructor(private readonly destino: DestinoDaApi) {}

  async trocarCodigo(dados: {
    codigo: string;
    nome: string;
    versao: string;
  }): Promise<{ agenteId: string; credencial: string }> {
    const resposta = await pedir(
      this.destino,
      { metodo: 'POST', caminho: 'pareamento', corpo: dados },
      null,
    );
    return ler(resposta, CREDENCIAL);
  }
}

/** A credencial só vai ao endereço em que foi emitida. */
export class ServidorHttp implements ServidorDoAgente, ServidorDeAtualizacoes {
  constructor(private readonly identidade: Identidade) {}

  async batimento(entrada: {
    versao: string;
    dispositivos: readonly { id: string; online: boolean }[];
  }): Promise<RespostaDoBatimento> {
    const dados = await this.ler(
      { metodo: 'POST', caminho: 'batimento', corpo: entrada },
      BATIMENTO,
    );
    return { ...dados, recebidoEm: new Date(dados.recebidoEm) };
  }

  alunosAutorizados(desde: number | null): Promise<PaginaDoCache> {
    const consulta = desde === null || desde === 0 ? '' : `&desde=${desde}`;
    return this.ler({ metodo: 'GET', caminho: `alunos-autorizados?limite=200${consulta}` }, PAGINA);
  }

  chavesPublicas(): Promise<ChavesDaAcademia> {
    return this.ler({ metodo: 'GET', caminho: 'chaves-publicas' }, CHAVES);
  }

  async dispositivos(): Promise<Dispositivo[]> {
    return (await this.ler({ metodo: 'GET', caminho: 'dispositivos' }, DISPOSITIVOS)).itens;
  }

  enviarAcessos(
    registros: readonly RegistroDeAcesso[],
    unidadeId: string | null,
  ): Promise<RespostaDoEnvio> {
    return this.ler(
      {
        metodo: 'POST',
        caminho: 'acessos',
        corpo: { registros, ...(unidadeId ? { unidadeId } : {}) },
      },
      ENVIO,
    );
  }

  async responderComando(comandoId: string, resposta: RespostaAoComando): Promise<void> {
    await pedir(
      this.identidade,
      {
        metodo: 'POST',
        caminho: `comandos/${encodeURIComponent(comandoId)}/resposta`,
        corpo: resposta,
      },
      this.identidade.credencial,
    );
  }

  async atualizacaoDisponivel(): Promise<PacoteAssinado | null> {
    return (await this.ler({ metodo: 'GET', caminho: 'atualizacao' }, ATUALIZACAO)).atualizacao;
  }

  async baixarPacote(tamanho: number): Promise<Uint8Array> {
    const resposta = await pedir(
      this.identidade,
      { metodo: 'GET', caminho: 'atualizacao/pacote', tempoLimiteMs: TEMPO_LIMITE_DO_PACOTE_MS },
      this.identidade.credencial,
    );
    // Não acumula mais do que o manifesto assinado anuncia.
    const partes: Uint8Array[] = [];
    let recebido = 0;
    try {
      for await (const parte of resposta.body ?? []) {
        recebido += parte.byteLength;
        if (recebido > tamanho) {
          throw new Error('o pacote é maior que o anunciado');
        }
        partes.push(parte);
      }
    } catch (erro) {
      throw new ErroDaApi(null, `O download da atualização falhou: ${textoDoErro(erro)}`);
    }
    return Buffer.concat(partes);
  }

  private async ler<T>(pedido: Pedido, formato: z.ZodType<T>): Promise<T> {
    return ler(await pedir(this.identidade, pedido, this.identidade.credencial), formato);
  }
}

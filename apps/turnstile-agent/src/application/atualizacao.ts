import {
  compararVersoes,
  conferirAssinatura,
  conferirConteudo,
  type Manifesto,
  type PacoteAssinado,
} from '../domain/atualizacao';
import { type Diario, textoDoErro } from './portas';

// Dois papéis separados (T24b). O serviço, com poucos privilégios, só BAIXA para a pasta de dados. O
// atualizador, uma tarefa do sistema que pode gravar em Arquivos de Programas, APLICA: ele não confia
// em nada do que está na pasta de dados e confere tudo de novo.

export const PRAZO_PARA_SUBIR_MS = 60_000;
/** Depois de se declarar no ar, o mesmo processo precisa continuar vivo por este tempo. */
export const ESTABILIDADE_MS = 10_000;
const INTERVALO_DA_ESPERA_MS = 1_000;

export interface ServidorDeAtualizacoes {
  atualizacaoDisponivel(): Promise<PacoteAssinado | null>;
  baixarPacote(tamanho: number): Promise<Uint8Array>;
}

/** Onde o pacote baixado espera o atualizador. */
export interface AreaDeEspera {
  ler(): PacoteAssinado | null;
  /** `null` quando não há arquivo ou ele passa do limite. */
  lerPacote(limite: number): Uint8Array | null;
  guardar(pacote: PacoteAssinado, conteudo: Uint8Array): void;
  limpar(): void;
}

export async function baixarAtualizacao(dependencias: {
  servidor: ServidorDeAtualizacoes;
  area: AreaDeEspera;
  chavePublica: string | null;
  versaoAtual: string;
  diario: Diario;
}): Promise<'sem-novidade' | 'ja-baixada' | 'baixada'> {
  const { servidor, area, chavePublica, versaoAtual, diario } = dependencias;
  if (!chavePublica) {
    return 'sem-novidade';
  }
  const pacote = await servidor.atualizacaoDisponivel();
  if (!pacote) {
    return 'sem-novidade';
  }
  const manifesto = conferirAssinatura(pacote, chavePublica);
  if (compararVersoes(manifesto.versao, versaoAtual) <= 0) {
    area.limpar();
    return 'sem-novidade';
  }
  if (area.ler()?.manifesto === pacote.manifesto) {
    return 'ja-baixada';
  }
  const conteudo = await servidor.baixarPacote(manifesto.tamanho);
  conferirConteudo(manifesto, conteudo);
  area.guardar(pacote, conteudo);
  diario.info('Atualização baixada; o atualizador vai aplicá-la', { versao: manifesto.versao });
  return 'baixada';
}

export interface EstadoDaAtualizacao {
  /** Uma troca começou e não terminou (queda de energia, por exemplo). */
  emAndamento: string | null;
  /** Versões que não subiram: não são tentadas de novo. */
  reprovadas: string[];
}

/** A pasta de instalação, onde só o administrador grava. */
export interface Instalacao {
  versaoInstalada(): Promise<string>;
  estado(): EstadoDaAtualizacao;
  guardarEstado(estado: EstadoDaAtualizacao): void;
  preparar(conteudo: Uint8Array): void;
  /** O executável atual vira o anterior e o preparado assume. */
  trocar(): void;
  /** Volta ao anterior; não faz nada se a troca não chegou a acontecer. */
  restaurar(): void;
  /** A versão nova passa a ser a de recuperação (é a que roda o atualizador). */
  confirmar(): void;
}

export interface ControleDoServico {
  parar(): Promise<void>;
  iniciar(): Promise<void>;
  rodando(): Promise<boolean>;
}

export interface Saude {
  versao: string;
  pid: number;
  /** ISO 8601. */
  desde: string;
}

export interface DependenciasDoAtualizador {
  area: Pick<AreaDeEspera, 'ler' | 'lerPacote'>;
  instalacao: Instalacao;
  servico: ControleDoServico;
  saude(): Saude | null;
  chavePublica: string | null;
  diario: Diario;
  agora(): number;
  esperar(milissegundos: number): Promise<void>;
}

export type ResultadoDaAtualizacao =
  | { situacao: 'nada' }
  | { situacao: 'recusada'; motivo: string }
  | { situacao: 'atualizada'; versao: string }
  | { situacao: 'revertida'; versao: string; motivo: string };

export async function aplicarAtualizacao(
  dependencias: DependenciasDoAtualizador,
): Promise<ResultadoDaAtualizacao> {
  const { area, instalacao, servico, chavePublica, diario } = dependencias;

  const interrompida = instalacao.estado().emAndamento;
  if (interrompida) {
    diario.aviso('Uma atualização foi interrompida; voltando à versão anterior', {
      versao: interrompida,
    });
    await servico.parar();
    instalacao.restaurar();
    instalacao.guardarEstado({ ...instalacao.estado(), emAndamento: null });
    await servico.iniciar();
  }

  const pacote = area.ler();
  if (!pacote) {
    return { situacao: 'nada' };
  }
  let manifesto: Manifesto;
  try {
    manifesto = conferirAssinatura(pacote, chavePublica);
    const instalada = await instalacao.versaoInstalada();
    // Um pacote antigo, mesmo bem assinado, não rebaixa o agente.
    if (
      compararVersoes(manifesto.versao, instalada) <= 0 ||
      instalacao.estado().reprovadas.includes(manifesto.versao)
    ) {
      return { situacao: 'nada' };
    }
    // Lido uma vez só: o que é conferido é exatamente o que é gravado.
    const conteudo = area.lerPacote(manifesto.tamanho);
    if (!conteudo) {
      return { situacao: 'nada' };
    }
    conferirConteudo(manifesto, conteudo);
    instalacao.preparar(conteudo);
  } catch (erro) {
    diario.erro('A atualização não foi aplicada', { motivo: textoDoErro(erro) });
    return { situacao: 'recusada', motivo: textoDoErro(erro) };
  }

  const { versao } = manifesto;
  instalacao.guardarEstado({ ...instalacao.estado(), emAndamento: versao });
  let motivo: string;
  try {
    await servico.parar();
    instalacao.trocar();
    const iniciadoEm = dependencias.agora();
    await servico.iniciar();
    if (await subiu(dependencias, versao, iniciadoEm)) {
      instalacao.guardarEstado({ ...instalacao.estado(), emAndamento: null });
      try {
        instalacao.confirmar();
      } catch (erro) {
        diario.aviso('Não renovei o atualizador', { motivo: textoDoErro(erro) });
      }
      diario.info('Agente atualizado', { versao });
      return { situacao: 'atualizada', versao };
    }
    motivo = `a versão ${versao} não subiu em ${PRAZO_PARA_SUBIR_MS / 1000} s`;
  } catch (erro) {
    motivo = textoDoErro(erro);
  }

  diario.erro('Voltando à versão anterior', { versao, motivo });
  await servico.parar();
  instalacao.restaurar();
  instalacao.guardarEstado({
    emAndamento: null,
    reprovadas: [...instalacao.estado().reprovadas, versao],
  });
  await servico.iniciar();
  return { situacao: 'revertida', versao, motivo };
}

/** No ar: o serviço roda, a versão nova se declarou e o mesmo processo segue assim por um tempo. */
async function subiu(
  { servico, saude, agora, esperar }: DependenciasDoAtualizador,
  versao: string,
  iniciadoEm: number,
): Promise<boolean> {
  const noAr = () => {
    const atual = saude();
    return atual && atual.versao === versao && Date.parse(atual.desde) >= iniciadoEm ? atual : null;
  };
  while (agora() - iniciadoEm < PRAZO_PARA_SUBIR_MS) {
    const primeira = noAr();
    if (primeira && (await servico.rodando())) {
      await esperar(ESTABILIDADE_MS);
      // Outro processo no lugar significa que o primeiro caiu e foi reiniciado.
      return noAr()?.pid === primeira.pid && (await servico.rodando());
    }
    await esperar(INTERVALO_DA_ESPERA_MS);
  }
  return false;
}

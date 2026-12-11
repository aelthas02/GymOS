import { Injectable } from '@nestjs/common';
import { rotuloDoMotivo } from '@gymos/shared-acesso';
import { centavos, formatarBrl } from '@gymos/shared-money';
import { RepositorioDeAcessos, type Acesso } from '../../acesso/application/portas';
import {
  type Contrato,
  RepositorioDeAlunos,
  RepositorioDeContratos,
  type Renovacao,
} from '../../alunos/application/portas';
import { type Aviso, RepositorioDeAvisos } from '../../avisos/application/portas';
import { RepositorioDePagamentos } from '../../cobranca/application/portas';
import type { FormaDoPagamento, Pagamento } from '../../cobranca/domain/pagamento';
import { type Mensagem, RepositorioDeMensagens } from '../../integracoes/application/portas';
import { type DataCivil, dataCivilEm, FUSO_PADRAO } from '../../platform/domain/relogio';
import { RepositorioDeAvaliacoes, type ResumoDaAvaliacao } from '../../saude/application/portas';
import { type ExecucaoDeTreino, RepositorioDeExecucoes } from '../../treinos/application/portas';
import type { Leitor } from './acompanhamento';
import { NaoEncontradoError } from './erros';
import { SaudeDoAcompanhamento } from './portas';

export const TIPOS_DE_EVENTO = [
  'pagamento',
  'acesso',
  'treino',
  'avaliacao',
  'aviso',
  'mensagem',
  'contrato',
] as const;
export type TipoDeEvento = (typeof TIPOS_DE_EVENTO)[number];

export const TONS_DO_EVENTO = ['positivo', 'neutro', 'alerta'] as const;
export type TomDoEvento = (typeof TONS_DO_EVENTO)[number];

/** Um acontecimento na vida do aluno na academia, já com o texto que o painel mostra. */
export interface EventoDaLinhaDoTempo {
  /** `tipo:id de origem`, estável entre páginas. */
  id: string;
  tipo: TipoDeEvento;
  quando: Date;
  /** O acontecimento só tem dia (contrato, avaliação): o painel não mostra a hora. */
  diaInteiro: boolean;
  titulo: string;
  detalhe: string | null;
  tom: TomDoEvento;
}

export interface PaginaDaLinhaDoTempo {
  itens: EventoDaLinhaDoTempo[];
  total: number;
  pagina: number;
  limite: number;
  /** Os tipos que quem pede pode ver (sem `saude:avaliacoes:ver`, sem avaliação). */
  tipos: TipoDeEvento[];
}

export interface ConsultaDaLinhaDoTempo {
  /** Vazio: todos os tipos que o leitor vê. */
  tipos: readonly TipoDeEvento[];
  pagina: number;
  limite: number;
}

const FORMA: Readonly<Record<FormaDoPagamento, string>> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  cartao_credito: 'Cartão de crédito',
  cartao_debito: 'Cartão de débito',
  cartao: 'Cartão',
  boleto: 'Boleto',
  link: 'Link de pagamento',
};

const METODO: Readonly<Record<Acesso['metodo'], string>> = {
  facial: 'reconhecimento facial',
  biometria: 'biometria',
  qr_code: 'QR code',
  manual: 'liberação manual',
};

const CANAL_DA_MENSAGEM: Readonly<Record<Mensagem['canal'], string>> = {
  whatsapp: 'WhatsApp',
  email: 'e-mail',
};

const TAMANHO_DO_RESUMO = 140;

const brl = (valor: number): string => formatarBrl(centavos(valor));

/** `2026-11-05` → `05/11/2026`. */
const dataBr = (dia: DataCivil): string => dia.split('-').reverse().join('/');

/** Meia-noite do dia em São Paulo (sem horário de verão desde 2019). */
const inicioDoDia = (dia: DataCivil): Date => new Date(`${dia}T00:00:00-03:00`);

const resumo = (texto: string): string => {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  return limpo.length > TAMANHO_DO_RESUMO ? `${limpo.slice(0, TAMANHO_DO_RESUMO - 1)}…` : limpo;
};

const porDia = (dia: DataCivil, tipo: TipoDeEvento, id: string) => ({
  id: `${tipo}:${id}`,
  tipo,
  quando: inicioDoDia(dia),
  diaInteiro: true,
});

export function eventoDoPagamento(pagamento: Pagamento): EventoDaLinhaDoTempo {
  const estornado = pagamento.situacao !== 'confirmado';
  const onde = pagamento.canal === 'balcao' ? 'no balcão' : 'online';
  return {
    id: `pagamento:${pagamento.id}`,
    tipo: 'pagamento',
    quando: pagamento.confirmadoEm,
    diaInteiro: false,
    titulo: estornado
      ? `Pagamento de ${brl(pagamento.valorCentavos)} estornado`
      : `Pagamento de ${brl(pagamento.valorCentavos)} confirmado`,
    detalhe: estornado
      ? `${FORMA[pagamento.forma]} ${onde} · ${brl(pagamento.estornadoCentavos)} devolvidos`
      : `${FORMA[pagamento.forma]} ${onde}`,
    tom: estornado ? 'alerta' : 'positivo',
  };
}

/** Entradas na academia (liberadas e negadas); as saídas ficam de fora. */
export function eventoDoAcesso(acesso: Acesso): EventoDaLinhaDoTempo | null {
  if (acesso.direcao !== 'entrada') {
    return null;
  }
  const negado = acesso.resultado === 'negado';
  return {
    id: `acesso:${acesso.id}`,
    tipo: 'acesso',
    quando: acesso.registradoEm,
    diaInteiro: false,
    titulo: negado ? 'Entrada negada' : 'Entrada na academia',
    detalhe: negado
      ? acesso.motivo
        ? rotuloDoMotivo(acesso.motivo)
        : null
      : acesso.resultado === 'tolerancia'
        ? `Por ${METODO[acesso.metodo]}, dentro da tolerância`
        : `Por ${METODO[acesso.metodo]}`,
    tom: negado ? 'alerta' : 'neutro',
  };
}

/**
 * Um treino finalizado por dia e treino: a execução com o esforço marca o fim (os treinos
 * desfeitos não contam).
 */
export function eventosDosTreinos(execucoes: readonly ExecucaoDeTreino[]): EventoDaLinhaDoTempo[] {
  const feitas = execucoes.filter((execucao) => !execucao.reaberta);
  const chave = (execucao: ExecucaoDeTreino) =>
    `${dataCivilEm(execucao.realizadoEm, FUSO_PADRAO)}|${execucao.treino ?? ''}`;
  const exercicios = new Map<string, number>();
  for (const execucao of feitas) {
    exercicios.set(chave(execucao), (exercicios.get(chave(execucao)) ?? 0) + 1);
  }
  return feitas
    .filter((execucao) => execucao.esforco !== null)
    .map((execucao) => {
      const total = exercicios.get(chave(execucao)) ?? 1;
      return {
        id: `treino:${execucao.id}`,
        tipo: 'treino',
        quando: execucao.realizadoEm,
        diaInteiro: false,
        titulo: execucao.treino ? `Treino ${execucao.treino} finalizado` : 'Treino finalizado',
        detalhe: `${total} ${total === 1 ? 'exercício' : 'exercícios'} · esforço ${execucao.esforco}`,
        tom: 'positivo',
      };
    });
}

export function eventoDaAvaliacao(avaliacao: ResumoDaAvaliacao): EventoDaLinhaDoTempo {
  return {
    ...porDia(avaliacao.data, 'avaliacao', avaliacao.id),
    titulo: 'Avaliação física',
    detalhe: avaliacao.temRestricoes ? 'Com restrições registradas' : null,
    tom: 'neutro',
  };
}

export function eventoDoAviso(aviso: Aviso): EventoDaLinhaDoTempo {
  return {
    id: `aviso:${aviso.id}`,
    tipo: 'aviso',
    quando: aviso.criadoEm,
    diaInteiro: false,
    titulo: `Aviso no app: ${aviso.titulo}`,
    detalhe: aviso.texto ? resumo(aviso.texto) : null,
    tom: 'neutro',
  };
}

/** Só as enviadas pela academia; as recebidas são conversa da Recepção. */
export function eventoDaMensagem(mensagem: Mensagem): EventoDaLinhaDoTempo | null {
  if (mensagem.direcao !== 'enviada') {
    return null;
  }
  const naoSaiu = mensagem.estado === 'recusada' || mensagem.estado === 'falha';
  const canal = CANAL_DA_MENSAGEM[mensagem.canal];
  return {
    id: `mensagem:${mensagem.id}`,
    tipo: 'mensagem',
    quando: mensagem.criadoEm,
    diaInteiro: false,
    titulo: naoSaiu ? `Mensagem por ${canal} não enviada` : `Mensagem enviada por ${canal}`,
    detalhe: resumo(mensagem.texto),
    tom: naoSaiu ? 'alerta' : 'neutro',
  };
}

/** Início, trancamento e encerramento de cada contrato, mais as renovações. */
export function eventosDosContratos(
  contratos: readonly Contrato[],
  renovacoes: readonly Renovacao[],
): EventoDaLinhaDoTempo[] {
  const eventos: EventoDaLinhaDoTempo[] = [];
  const planos = new Map(contratos.map((contrato) => [contrato.id, contrato.planoNome]));
  const renovados = new Set(renovacoes.map((renovacao) => renovacao.contratoId));
  for (const contrato of contratos) {
    const valor = `${brl(contrato.valorTotalCentavos)} em ${contrato.parcelas}x`;
    eventos.push({
      ...porDia(contrato.inicio, 'contrato', `${contrato.id}:inicio`),
      titulo: `Contrato do plano ${contrato.planoNome} iniciado`,
      // Renovado, o `fim` guardado já é o da última renovação: a vigência fica nas renovações.
      detalhe: renovados.has(contrato.id) ? valor : `${valor} · até ${dataBr(contrato.fim)}`,
      tom: 'positivo',
    });
    if (contrato.trancadoDesde) {
      eventos.push({
        ...porDia(contrato.trancadoDesde, 'contrato', `${contrato.id}:trancado`),
        titulo: `Contrato do plano ${contrato.planoNome} trancado`,
        detalhe: contrato.trancadoAte ? `Até ${dataBr(contrato.trancadoAte)}` : null,
        tom: 'alerta',
      });
    }
    if (contrato.encerradoEm) {
      eventos.push({
        ...porDia(contrato.encerradoEm, 'contrato', `${contrato.id}:encerrado`),
        titulo: `Contrato do plano ${contrato.planoNome} encerrado`,
        detalhe:
          contrato.motivoDoEncerramento === 'atraso'
            ? 'Por atraso no pagamento'
            : contrato.motivoDoEncerramento === 'vigencia'
              ? 'Fim da vigência'
              : null,
        tom: 'alerta',
      });
    }
  }
  for (const renovacao of renovacoes) {
    const plano = planos.get(renovacao.contratoId);
    eventos.push({
      ...porDia(
        renovacao.renovadoEm,
        'contrato',
        `${renovacao.contratoId}:renovado:${renovacao.fimAnterior}`,
      ),
      titulo: plano ? `Contrato do plano ${plano} renovado` : 'Contrato renovado',
      detalhe: `Vigência até ${dataBr(renovacao.novoFim)}`,
      tom: 'positivo',
    });
  }
  return eventos;
}

/** Do mais novo ao mais antigo; no empate, a ordem do id (estável entre páginas). */
export function ordenar(eventos: EventoDaLinhaDoTempo[]): EventoDaLinhaDoTempo[] {
  return eventos.sort(
    (a, b) => b.quando.getTime() - a.quando.getTime() || a.id.localeCompare(b.id),
  );
}

/**
 * Linha do tempo da ficha do aluno: pagamentos, entradas, treinos finalizados, avaliações, avisos,
 * mensagens enviadas e mudanças de contrato, em ordem cronológica. Lê cada domínio pelo próprio
 * repositório; a avaliação física (dado de saúde) só entra com `saude:avaliacoes:ver` e só com o
 * dia (nada é decifrado), e os avisos de saúde seguem a mesma regra.
 */
@Injectable()
export class LinhaDoTempoDoAluno {
  constructor(
    private readonly alunos: RepositorioDeAlunos,
    private readonly contratos: RepositorioDeContratos,
    private readonly pagamentos: RepositorioDePagamentos,
    private readonly acessos: RepositorioDeAcessos,
    private readonly execucoes: RepositorioDeExecucoes,
    private readonly avaliacoes: RepositorioDeAvaliacoes,
    private readonly avisos: RepositorioDeAvisos,
    private readonly mensagens: RepositorioDeMensagens,
    private readonly saude: SaudeDoAcompanhamento,
  ) {}

  async listar(
    alunoId: string,
    leitor: Leitor,
    consulta: ConsultaDaLinhaDoTempo,
  ): Promise<PaginaDaLinhaDoTempo> {
    if ((await this.alunos.nome(alunoId)) === null) {
      throw new NaoEncontradoError('Aluno');
    }
    const tipos = TIPOS_DE_EVENTO.filter((tipo) => tipo !== 'avaliacao' || leitor.veSaude);
    const pedidos = consulta.tipos.length
      ? tipos.filter((tipo) => consulta.tipos.includes(tipo))
      : tipos;
    const eventos = ordenar(
      (await Promise.all(pedidos.map((tipo) => this.doTipo(tipo, alunoId, leitor)))).flat(),
    );
    const inicio = (consulta.pagina - 1) * consulta.limite;
    return {
      itens: eventos.slice(inicio, inicio + consulta.limite),
      total: eventos.length,
      pagina: consulta.pagina,
      limite: consulta.limite,
      tipos,
    };
  }

  private async doTipo(
    tipo: TipoDeEvento,
    alunoId: string,
    leitor: Leitor,
  ): Promise<EventoDaLinhaDoTempo[]> {
    switch (tipo) {
      case 'pagamento':
        return (await this.pagamentos.doAluno(alunoId)).map(eventoDoPagamento);
      case 'acesso':
        return (await this.acessos.doAluno(alunoId)).flatMap((a) => eventoDoAcesso(a) ?? []);
      case 'treino':
        return eventosDosTreinos(await this.execucoes.doAluno(alunoId));
      case 'avaliacao':
        return leitor.veSaude && (await this.saude.ligada())
          ? (await this.avaliacoes.resumosDoAluno(alunoId)).map(eventoDaAvaliacao)
          : [];
      case 'aviso':
        return (await this.avisos.doDestinatario({ tipo: 'aluno', id: alunoId }))
          .filter((aviso) => aviso.tipo !== 'saude' || leitor.veSaude)
          .map(eventoDoAviso);
      case 'mensagem':
        return (await this.mensagens.doAluno(alunoId)).flatMap((m) => eventoDaMensagem(m) ?? []);
      case 'contrato': {
        const [contratos, renovacoes] = await Promise.all([
          this.contratos.doAluno(alunoId),
          this.contratos.renovacoesDoAluno(alunoId),
        ]);
        return eventosDosContratos(contratos, renovacoes);
      }
    }
  }
}

import { Injectable } from '@nestjs/common';
import type { ModuloExtra, Permissao } from '../../autenticacao/domain/permissoes';

// Portas do Início (T18): cada domínio registra no `onModuleInit` o que tem a dizer, e a tela junta
// tudo sem conhecer nenhum deles. Quem agrega é o módulo `inicio`.

/** `urgente` já está atrasado ou é de hoje; `proxima` é para os próximos dias. */
export const PRIORIDADES_DA_PENDENCIA = ['urgente', 'proxima'] as const;
export type PrioridadeDaPendencia = (typeof PRIORIDADES_DA_PENDENCIA)[number];

export interface AcaoDaPendencia {
  /** Texto do botão ("Cobrar"). */
  rotulo: string;
  /** Caminho do painel. */
  rota: string;
  parametros?: Record<string, string>;
}

export interface PendenciaDoInicio {
  /** Estável entre leituras: `<tipo>:<id do item>`. */
  id: string;
  tipo: string;
  prioridade: PrioridadeDaPendencia;
  /** Dia (`AAAA-MM-DD`) ou instante ISO: dentro da prioridade, o mais antigo vem primeiro. */
  data: string;
  titulo: string;
  detalhe: string;
  badge: string;
  acao: AcaoDaPendencia;
}

interface ProvedorDoInicio {
  /** Único: `<dominio>.<assunto>`. */
  readonly nome: string;
  /** Módulo extra dono do provedor: desligado no tenant, o provedor é ignorado. */
  readonly modulo?: ModuloExtra;
  /** Basta uma: quem não tem nenhuma não vê o que este provedor traz. */
  readonly permissoes: readonly Permissao[];
}

export interface ProvedorDePendencias extends ProvedorDoInicio {
  pendencias(): Promise<PendenciaDoInicio[]>;
}

export interface IndicadorDoDia {
  chave: string;
  rotulo: string;
  valor: number;
  ordem: number;
}

export interface ItemDaListaDoDia {
  destaque: string;
  texto: string;
  complemento: string;
  /** O complemento pede atenção ("Sem professor"). */
  alerta: boolean;
}

export interface ListaDoDia {
  chave: string;
  titulo: string;
  ordem: number;
  itens: ItemDaListaDoDia[];
}

export interface EtiquetasDoDia {
  chave: string;
  titulo: string;
  ordem: number;
  itens: string[];
}

export interface FrequenciaDoDia {
  /** Dias da janela da média. */
  dias: number;
  faixas: { hora: number; mediaPorDia: number }[];
  horarioMaisCheio: number | null;
}

/** O que um domínio põe no bloco "Hoje na academia" e no gráfico do Início. */
export interface ResumoDoDia {
  indicadores?: IndicadorDoDia[];
  listas?: ListaDoDia[];
  etiquetas?: EtiquetasDoDia[];
  frequenciaPorHorario?: FrequenciaDoDia;
}

export interface ProvedorDeResumoDoDia extends ProvedorDoInicio {
  resumo(): Promise<ResumoDoDia>;
}

@Injectable()
export class RegistroDoInicio {
  private readonly dePendencias = new Map<string, ProvedorDePendencias>();
  private readonly deResumo = new Map<string, ProvedorDeResumoDoDia>();

  registrarPendencias(provedor: ProvedorDePendencias): void {
    this.dePendencias.set(provedor.nome, provedor);
  }

  registrarResumo(provedor: ProvedorDeResumoDoDia): void {
    this.deResumo.set(provedor.nome, provedor);
  }

  provedoresDePendencias(): ProvedorDePendencias[] {
    return [...this.dePendencias.values()];
  }

  provedoresDeResumo(): ProvedorDeResumoDoDia[] {
    return [...this.deResumo.values()];
  }
}

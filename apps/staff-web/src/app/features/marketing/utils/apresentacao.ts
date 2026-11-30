import { HttpErrorResponse } from '@angular/common/http';
import { type BadgeVariant, cssVar, type WeekDay } from '@gymos/ui';
import type {
  Agenda,
  Canal,
  ChaveDoCanal,
  EstadoDaTela,
  Grupo,
  ModeloDeArte,
  ModeloDeMensagem,
  Publico,
} from '../models/marketing';

export const estadoDoErro = (falha: unknown): EstadoDaTela =>
  falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro';

const FUSO = 'America/Sao_Paulo';
const DIA_EM_MS = 86_400_000;

const dataCivil = (instante: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(instante);

const horario = (instante: Date): string =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    hour: '2-digit',
    minute: '2-digit',
  }).format(instante);

export const horaDeAgora = (): string => horario(new Date());

export const mesAtual = (): string => dataCivil(new Date()).slice(0, 7);

/** O valor de um `datetime-local` é o horário de São Paulo (sem horário de verão desde 2019). */
export const instanteDoCampo = (valor: string): string =>
  new Date(`${valor}:00-03:00`).toISOString();

/** "Hoje 07:10", "Ontem", "Há 3 dias", "Há 1 semana". */
export function quandoFoi(instante: string | null): string {
  if (!instante) {
    return 'Nunca';
  }
  const data = new Date(instante);
  const dias = Math.round(
    (Date.parse(dataCivil(new Date())) - Date.parse(dataCivil(data))) / DIA_EM_MS,
  );
  if (dias <= 0) {
    return `Hoje ${horario(data)}`;
  }
  if (dias === 1) {
    return 'Ontem';
  }
  if (dias < 7) {
    return `Há ${dias} dias`;
  }
  const semanas = Math.floor(dias / 7);
  return `Há ${semanas} ${semanas === 1 ? 'semana' : 'semanas'}`;
}

export const numero = (valor: number): string => valor.toLocaleString('pt-BR');

/** "312", "12,4 mil", "46 mil". */
export const numeroCompacto = (valor: number): string =>
  valor < 1000
    ? String(valor)
    : `${(valor / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;

export const NOME_DO_CANAL: Readonly<Record<ChaveDoCanal, string>> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  whatsapp: 'WhatsApp',
};

const NOMES_NA_AGENDA: Readonly<Record<string, string>> = { ...NOME_DO_CANAL, email: 'E-mail' };

export function descricaoDoCanal(canal: Canal): string {
  if (canal.canal === 'whatsapp') {
    return 'Status e lista de transmissão';
  }
  if (!canal.contaNome) {
    return 'Nenhuma conta conectada';
  }
  return canal.canal === 'instagram' ? `${canal.contaNome} · feed e stories` : canal.contaNome;
}

interface Etiqueta {
  texto: string;
  tom: BadgeVariant;
}

export const ESTADO_DA_CONEXAO: Readonly<Record<Canal['estado'], Etiqueta>> = {
  conectado: { texto: 'Conectado', tom: 'ok' },
  verificacao_pendente: { texto: 'Verificação pendente', tom: 'soon' },
  expirado: { texto: 'Expirado', tom: 'late' },
  desconectado: { texto: 'Desconectado', tom: 'off' },
};

export const SITUACAO_DO_GRUPO: Readonly<Record<Grupo['situacao'], Etiqueta>> = {
  ativo: { texto: 'Ativo', tom: 'ok' },
  quase_cheio: { texto: 'Quase cheio', tom: 'soon' },
  cheio: { texto: 'Cheio', tom: 'late' },
};

export const TIPO_DO_GRUPO: Readonly<Record<Grupo['tipo'], string>> = {
  aviso_geral: 'Aviso geral',
  aula: 'Aula',
  equipe: 'Equipe',
};

export const TIPO_DO_MODELO: Readonly<Record<ModeloDeMensagem['tipo'], string>> = {
  cobranca: 'Cobrança',
  relacionamento: 'Relacionamento',
  retencao: 'Retenção',
  vendas: 'Vendas',
};

/** O editor não tem o campo "Tipo": o modelo novo recebe o tipo pelo público. */
export function tipoPeloPublico({ tipo }: Publico): ModeloDeMensagem['tipo'] {
  if (tipo === 'vencem_em') {
    return 'cobranca';
  }
  if (tipo === 'sem_vir') {
    return 'retencao';
  }
  return tipo === 'leads' ? 'vendas' : 'relacionamento';
}

export const chaveDoPublico = ({ tipo, dias }: Publico): string => `${tipo}:${dias ?? ''}`;

const DIAS_DA_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const COR_DA_MENSAGEM = cssVar('chart-5');

export function diasDaAgenda(agenda: Agenda, modelos: readonly ModeloDeArte[]): WeekDay[] {
  return DIAS_DA_SEMANA.map((nome, indice) => {
    const dia = new Date(Date.parse(`${agenda.de}T00:00:00Z`) + indice * DIA_EM_MS)
      .toISOString()
      .slice(0, 10);
    return {
      label: `${nome} ${Number(dia.slice(8))}`,
      items: agenda.itens
        .filter((item) => dataCivil(new Date(item.quando)) === dia)
        .map((item) => ({
          id: item.id,
          title: item.titulo,
          lines: [{ text: item.canais.map((canal) => NOMES_NA_AGENDA[canal] ?? canal).join(', ') }],
          color:
            modelos.find((modelo) => modelo.chave === item.modeloDeArte)?.cor ?? COR_DA_MENSAGEM,
        })),
    };
  });
}

/** Aspas dobradas e prefixo nas fórmulas, para a planilha não executar o texto. */
function celula(valor: string | number): string {
  const texto = String(valor);
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replace(/"/g, '""')}"`;
}

/** BOM: o Excel só lê os acentos com ela. */
const MARCA_DO_UTF8 = String.fromCharCode(0xfeff);

export const csv = (linhas: readonly (readonly (string | number)[])[]): string =>
  `${MARCA_DO_UTF8}${linhas.map((linha) => linha.map(celula).join(';')).join('\r\n')}`;

/** "08h às 20h" (com minutos quando houver). */
export function janelaEmTexto(inicio: string, fim: string): string {
  const curto = (valor: string) => (valor.endsWith(':00') ? `${valor.slice(0, 2)}h` : valor);
  return `${curto(inicio)} às ${curto(fim)}`;
}

const JANELA = /^\s*(\d{1,2})(?:[h:](\d{2})?)?\s*(?:às|as|a|-)\s*(\d{1,2})(?:[h:](\d{2})?)?\s*$/i;

export function lerJanela(texto: string): { inicio: string; fim: string } | null {
  const partes = JANELA.exec(texto);
  if (!partes) {
    return null;
  }
  const [, h1 = '', m1, h2 = '', m2] = partes;
  return {
    inicio: `${h1.padStart(2, '0')}:${m1 ?? '00'}`,
    fim: `${h2.padStart(2, '0')}:${m2 ?? '00'}`,
  };
}

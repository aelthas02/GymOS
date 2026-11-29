import { centavos, formatarBrl } from '@gymos/shared-money';
import { formatarDataBr, formatarTelefone } from '@gymos/shared-pipes/formatadores';
import type { BadgeVariant, ChatMessage } from '@gymos/ui';
import type { AcessoDaRecepcao, CobrancaDeHoje, DetalheDaConversa } from '../models/recepcao';

const plural = (quantos: number): string => `${quantos} ${quantos === 1 ? 'dia' : 'dias'}`;

/** "09h12", em São Paulo. */
export const horaComH = (instante: string | Date): string =>
  formatarDataBr(instante, 'hora').replace(':', 'h');

/** `2026-11-13` → "13/11"; sem data, traço. */
export const diaEMes = (dia: string | null): string =>
  dia ? `${dia.slice(8, 10)}/${dia.slice(5, 7)}` : '—';

export const reais = (valor: number | null): string =>
  valor === null ? '—' : formatarBrl(centavos(valor));

/** A etiqueta de cada linha de "Chegando agora". */
export function etiquetaDaChegada(acesso: AcessoDaRecepcao): { texto: string; tom: BadgeVariant } {
  const emAtraso = acesso.motivo === 'mensalidade_em_atraso';
  if (acesso.resultado === 'negado') {
    const motivo = emAtraso ? 'Pagamento em atraso' : (acesso.motivoTexto ?? 'Entrada negada');
    return { texto: motivo, tom: 'late' };
  }
  const hora = horaComH(acesso.registradoEm);
  return acesso.resultado === 'tolerancia'
    ? { texto: `Liberado em atraso ${hora}`, tom: 'soon' }
    : { texto: `Liberado ${hora}`, tom: 'ok' };
}

export function prazoDaCobranca({ situacao, dias }: CobrancaDeHoje): string {
  if (situacao === 'em_atraso') {
    return `${plural(dias)} de atraso`;
  }
  return dias === 0 ? 'vence hoje' : `vence em ${plural(dias)}`;
}

export const SELOS: Record<DetalheDaConversa['situacao'], { texto: string; tom: BadgeVariant }> = {
  em_atraso: { texto: 'Em atraso', tom: 'late' },
  a_vencer: { texto: 'A vencer', tom: 'soon' },
  sem_treinar: { texto: 'Sem treinar', tom: 'off' },
  em_dia: { texto: 'Em dia', tom: 'ok' },
};

/** O selo do cabeçalho da conversa: "Em atraso, 6 dias". */
export function seloDaConversa({ situacao, diasDeAtraso }: DetalheDaConversa): {
  texto: string;
  tom: BadgeVariant;
} {
  const selo = SELOS[situacao];
  return situacao === 'em_atraso'
    ? { ...selo, texto: `${selo.texto}, ${plural(diasDeAtraso)}` }
    : selo;
}

/** "Plano mensal, (11) 99999-0000". */
export function linhaDoAluno({ planoNome, telefone }: DetalheDaConversa['aluno']): string {
  const plano = planoNome ? `Plano ${planoNome.toLocaleLowerCase('pt-BR')}` : 'Sem plano';
  return telefone ? `${plano}, ${formatarTelefone(telefone)}` : plano;
}

/** "hoje", "ontem" ou "em 12/11", pelo calendário de São Paulo. */
function quando(instante: string, agora: Date): string {
  const dia = formatarDataBr(instante);
  if (dia === formatarDataBr(agora)) {
    return 'hoje';
  }
  const ontem = new Date(agora.getTime() - 24 * 60 * 60 * 1000);
  return dia === formatarDataBr(ontem) ? 'ontem' : `em ${dia.slice(0, 5)}`;
}

export function mensagensDaConversa(conversa: DetalheDaConversa, agora: Date): ChatMessage[] {
  const primeiroNome = conversa.aluno.nome.split(' ')[0] ?? conversa.aluno.nome;
  return conversa.mensagens.map((mensagem) => {
    const dia = quando(mensagem.criadaEm, agora);
    const hora = horaComH(mensagem.criadaEm);
    let meta: string;
    if (mensagem.direcao === 'recebida') {
      meta =
        dia === 'hoje'
          ? `${primeiroNome}, ${hora}`
          : `${primeiroNome}, ${dia.replace(/^em /, '')}, ${hora}`;
    } else if (mensagem.estado === 'falha') {
      meta = `Não enviada ${dia}, ${hora}`;
    } else {
      meta = `Enviada ${dia}, ${hora}, pela recepção`;
    }
    return { id: mensagem.id, direction: mensagem.direcao, text: mensagem.texto, meta };
  });
}

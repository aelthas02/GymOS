import type { RelatorioDaImportacao } from '../../alunos/models/aluno';
import { celulaDeCsv } from '../../alunos/utils/apresentacao';
import type { ImportacaoDoAssistente } from '../models/progresso';

/** O limite de linhas que a tela do passo 5 promete. */
export const LINHAS_MAXIMAS_DA_PLANILHA = 5000;
/** Os limites que a API do progresso aceita. */
const LINHAS_GUARDADAS = 500;
const TAMANHO_DO_MOTIVO = 200;

/** "Baixar exemplo preenchido" usa o modelo completo; "Baixar modelo", só o cabeçalho. */
export function soOCabecalho(
  modelo: readonly (readonly string[])[],
): readonly (readonly string[])[] {
  return modelo.slice(0, 1);
}

/**
 * O que fica no progresso: quantos entraram e as linhas com problema, sem nome nem CPF. Outra
 * planilha soma os criados e substitui as linhas.
 */
export function resumoDaImportacao(
  relatorio: RelatorioDaImportacao,
  anterior: ImportacaoDoAssistente | null,
): ImportacaoDoAssistente {
  return {
    criados: (anterior?.criados ?? 0) + relatorio.criados,
    linhasComProblema: relatorio.linhas.length,
    linhas: relatorio.linhas.slice(0, LINHAS_GUARDADAS).map(({ linha, situacao, motivo }) => ({
      linha,
      situacao,
      motivo: motivo.slice(0, TAMANHO_DO_MOTIVO),
    })),
  };
}

export function textoDosImportados({ criados, linhasComProblema }: ImportacaoDoAssistente): string {
  const alunos = criados === 1 ? '1 aluno importado' : `${criados} alunos importados`;
  if (linhasComProblema === 0) {
    return alunos;
  }
  return linhasComProblema === 1
    ? `${alunos}, 1 linha para corrigir`
    : `${alunos}, ${linhasComProblema} linhas para corrigir`;
}

export function csvDasLinhas({ linhas }: ImportacaoDoAssistente): string {
  return [
    'Linha;Situação;Motivo',
    ...linhas.map((item) =>
      [String(item.linha), item.situacao === 'pulada' ? 'Pulada' : 'Para corrigir', item.motivo]
        .map(celulaDeCsv)
        .join(';'),
    ),
  ].join('\r\n');
}

import type { Plano } from '../../planos/models/plano';
import type { Progresso } from '../models/progresso';
import { textoDosImportados } from './importacao';

export interface ItemDoResumo {
  readonly titulo: string;
  readonly detalhe: string;
  /** Falso mostra o alerta "!". */
  readonly pronto: boolean;
}

export interface DadosDoResumo {
  readonly progresso: Progresso;
  readonly planos: readonly Plano[];
  readonly temLogotipo: boolean;
  /** Há um agente pareado e no ar. */
  readonly catracaConectada: boolean;
}

function lista(nomes: readonly string[]): string {
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : (nomes[0] ?? '');
}

/** "Tudo pronto": um item por passo; o passo pulado ou sem resultado aparece com alerta. */
export function resumoDosPassos({
  progresso,
  planos,
  temLogotipo,
  catracaConectada,
}: DadosDoResumo): readonly ItemDoResumo[] {
  const concluido = (passo: number): boolean =>
    progresso.situacoes.some((item) => item.passo === passo && item.situacao === 'concluido');
  const item = (
    titulo: string,
    pronto: boolean,
    feito: () => string,
    falta: string,
  ): ItemDoResumo => ({ titulo, pronto, detalhe: pronto ? feito() : falta });

  const ativos = planos.filter((plano) => plano.ativo).map((plano) => plano.nome);
  const convites = progresso.funcionarioIds.length;
  const importado = progresso.importacao;

  return [
    item(
      'Identidade visual',
      concluido(1),
      () => (temLogotipo ? 'Nome, logotipo e cor definidos' : 'Nome e cor definidos'),
      'Passo pulado. Termine em Configurações.',
    ),
    item(
      'Planos',
      concluido(2) && ativos.length > 0,
      () =>
        `${ativos.length === 1 ? '1 plano ativo' : `${ativos.length} planos ativos`}: ${lista(ativos)}`,
      concluido(2)
        ? 'Nenhum plano ativo. Cadastre em Planos.'
        : 'Passo pulado. Cadastre em Planos.',
    ),
    item(
      'Equipe',
      concluido(3) && convites > 0,
      () => (convites === 1 ? '1 convite enviado' : `${convites} convites enviados`),
      concluido(3)
        ? 'Nenhum convite enviado. Convide em Equipe.'
        : 'Passo pulado. Convide em Equipe.',
    ),
    item(
      'Catraca',
      concluido(4) && catracaConectada,
      () => 'Agente conectado',
      'Aguardando conexão do agente. Termine em Configurações.',
    ),
    item(
      'Alunos',
      concluido(5) && (importado?.criados ?? 0) > 0,
      () => (importado ? textoDosImportados(importado) : ''),
      'Nenhum aluno importado. Importe em Alunos, aba Importar alunos.',
    ),
  ];
}

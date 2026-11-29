import { centavos, formatarBrl, interpretarBrl } from '@gymos/shared-money';
import type { DadosDoPlano, Plano } from '../../planos/models/plano';
import { dadosDoPlano, textoDaDuracao } from '../../planos/utils/apresentacao';
import type { Progresso } from '../models/progresso';

/** Uma linha do passo 2, com os textos dos campos. `chave` liga a linha ao plano criado. */
export interface LinhaDePlano {
  readonly chave: string;
  readonly usar: boolean;
  readonly nome: string;
  readonly valor: string;
  readonly duracao: string;
  readonly parcelas: string;
}

const PREFIXO_DOS_EXTRAS = 'extra-';

/** Os três modelos de `Passo2.html`. */
export const PLANOS_SUGERIDOS: readonly LinhaDePlano[] = [
  { chave: 'mensal', usar: true, nome: 'Mensal', valor: '119,00', duracao: '1 mês', parcelas: '1' },
  {
    chave: 'trimestral',
    usar: true,
    nome: 'Trimestral',
    valor: '297,00',
    duracao: '3 meses',
    parcelas: '3',
  },
  {
    chave: 'anual',
    usar: true,
    nome: 'Anual',
    valor: '948,00',
    duracao: '12 meses',
    parcelas: '9',
  },
];

export function textoDoValor(valorTotalCentavos: number): string {
  return formatarBrl(centavos(valorTotalCentavos)).replace(/^R\$\s*/, '');
}

/** "12", "12 meses" ou "1 mês" viram o número de meses; outro texto é inválido. */
export function mesesDoTexto(texto: string): number | null {
  const achado = /^\s*(\d{1,3})\s*(m[eê]s(es)?)?\s*$/i.exec(texto);
  return achado ? Number(achado[1]) : null;
}

function mesmoNome(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** O plano de uma linha: o ligado pelo progresso ou, sem ligação, o de mesmo nome. */
export function planoDaLinha(
  linha: Pick<LinhaDePlano, 'chave' | 'nome'>,
  ligacoes: Progresso['planos'],
  planos: readonly Plano[],
): Plano | undefined {
  const ligado = ligacoes.find((item) => item.chave === linha.chave)?.planoId;
  const idsDeOutras = new Set(
    ligacoes.filter((item) => item.chave !== linha.chave).map((item) => item.planoId),
  );
  return (
    planos.find((plano) => plano.id === ligado) ??
    planos.find((plano) => !idsDeOutras.has(plano.id) && mesmoNome(plano.nome, linha.nome))
  );
}

function linhaDoPlano(chave: string, plano: Plano): LinhaDePlano {
  return {
    chave,
    usar: plano.ativo,
    nome: plano.nome,
    valor: textoDoValor(plano.valorTotalCentavos),
    duracao: textoDaDuracao(plano.duracaoMeses),
    parcelas: String(plano.parcelas),
  };
}

/** As linhas para retomar: os modelos (com o que já foi salvo) e os planos extras criados aqui. */
export function linhasIniciais(
  progresso: Progresso,
  planos: readonly Plano[],
): readonly LinhaDePlano[] {
  const jaConcluido = progresso.situacoes.some(
    (item) => item.passo === 2 && item.situacao === 'concluido',
  );
  const sugeridas = PLANOS_SUGERIDOS.map((sugerida) => {
    const plano = planoDaLinha(sugerida, progresso.planos, planos);
    // Passo já concluído sem o plano: foi desmarcado.
    return plano ? linhaDoPlano(sugerida.chave, plano) : { ...sugerida, usar: !jaConcluido };
  });
  const extras = progresso.planos
    .filter((ligacao) => ligacao.chave.startsWith(PREFIXO_DOS_EXTRAS))
    .flatMap((ligacao) => {
      const plano = planos.find((item) => item.id === ligacao.planoId);
      return plano ? [linhaDoPlano(ligacao.chave, plano)] : [];
    });
  return [...sugeridas, ...extras];
}

export function novaLinhaExtra(linhas: readonly LinhaDePlano[]): LinhaDePlano {
  const usados = linhas.map((linha) => Number(linha.chave.slice(PREFIXO_DOS_EXTRAS.length)) || 0);
  return {
    chave: `${PREFIXO_DOS_EXTRAS}${Math.max(0, ...usados) + 1}`,
    usar: true,
    nome: '',
    valor: '',
    duracao: '',
    parcelas: '1',
  };
}

/** Problema dos campos de uma linha marcada (os limites são os da API), ou nulo. */
export function problemaDaLinha(linha: LinhaDePlano): string | null {
  if (!linha.usar) {
    return null;
  }
  if (linha.nome.trim() === '') {
    return 'Informe o nome do plano.';
  }
  if ((interpretarBrl(linha.valor) ?? 0) <= 0) {
    return 'Informe o valor total, maior que zero.';
  }
  const meses = mesesDoTexto(linha.duracao);
  if (meses === null || meses < 1 || meses > 120) {
    return 'Informe a duração em meses, de 1 a 120.';
  }
  const parcelas = Number(linha.parcelas);
  if (!/^\d+$/.test(linha.parcelas) || parcelas < 1 || parcelas > meses) {
    return 'As parcelas vão de 1 até a duração em meses.';
  }
  return null;
}

/** O que fazer com o plano de uma linha; `null` quando não há nada a gravar. */
export interface MudancaDoPlano {
  /** Nulo cria o plano. */
  readonly id: string | null;
  readonly dados: DadosDoPlano;
}

/**
 * Marcada sem plano cria; marcada com plano atualiza só se mudou; desmarcada com plano ativo
 * inativa; desmarcada sem plano não cria. Continuar de novo, sem mudanças, não grava nada.
 */
export function mudancaDaLinha(
  linha: LinhaDePlano,
  existente: Plano | undefined,
): MudancaDoPlano | null {
  if (!linha.usar) {
    return existente?.ativo
      ? { id: existente.id, dados: { ...dadosDoPlano(existente), ativo: false } }
      : null;
  }
  const campos = {
    nome: linha.nome.trim(),
    valorTotalCentavos: interpretarBrl(linha.valor) ?? 0,
    duracaoMeses: mesesDoTexto(linha.duracao) ?? 0,
    parcelas: Number(linha.parcelas),
    ativo: true,
  };
  if (!existente) {
    return {
      id: null,
      dados: {
        ...campos,
        formaDeCobranca: 'cartao_ou_pix',
        modalidades: ['Musculação'],
        acessosPorSemana: null,
        renovacaoAutomatica: true,
      },
    };
  }
  const mudou = (Object.keys(campos) as (keyof typeof campos)[]).some(
    (campo) => existente[campo] !== campos[campo],
  );
  return mudou ? { id: existente.id, dados: { ...dadosDoPlano(existente), ...campos } } : null;
}

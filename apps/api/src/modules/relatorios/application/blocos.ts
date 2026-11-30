import { Injectable } from '@nestjs/common';
import { type Centavos, centavos, pontosBase } from '@gymos/shared-money';
import { formatarBrl, formatarPercentual } from '@gymos/shared-pipes/formatadores';
import { somarDias } from '../../alunos/domain/datas';
import { OcupacaoDasAulasNoPeriodo } from '../../aulas/application/leituras';
import { Financeiro, type ResultadoDoMes } from '../../financeiro/application/financeiro';
import {
  intervaloDoMes,
  mesDaData,
  porcentagensInteiras,
  rotuloDoMes,
} from '../../financeiro/domain/financeiro';
import { BLOCOS, type ChaveDeBloco } from '../domain/catalogo';
import {
  contarAdesoes,
  contarRenovacoes,
  saldoDeAdesoes,
  taxaDeRenovacao,
} from '../domain/formulas';
import {
  agrupar,
  DIAS_DA_SEMANA,
  type Grupo,
  indiceNaSemana,
  TURNOS,
  turnoDaHora,
} from '../domain/periodos';
import { filtroDoFinanceiro, FontesDosRelatorios, maior, menor } from './fontes';
import type { Bloco, FiltrosDoRelatorio } from './resultados';

type Conteudo = Omit<Bloco, 'chave' | 'titulo' | 'destaque' | 'destaqueTexto' | 'vazio'> &
  Partial<Pick<Bloco, 'titulo' | 'destaque' | 'destaqueTexto' | 'vazio'>>;

const PLANOS_NA_ROSCA = 5;
const AULAS_NO_BLOCO = 5;

const ORIGENS_DO_BLOCO: ReadonlyArray<{ rotulo: string; origens: readonly string[] }> = [
  { rotulo: 'Planos', origens: ['mensalidade', 'plano'] },
  { rotulo: 'Loja', origens: ['loja'] },
  { rotulo: 'Personal', origens: ['personal'] },
  { rotulo: 'Nutrição', origens: ['nutricao'] },
  { rotulo: 'Aulas avulsas', origens: ['aula_avulsa'] },
];

const POR_GRUPO = { mes: 'mês', trimestre: 'trimestre', ano: 'ano' } as const;

export const reaisSemCentavos = (valor: number): string =>
  formatarBrl(centavos(Math.round(valor / 100) * 100)).replace(/,00$/, '');

const indiceDoMaior = (valores: readonly number[]): number | null => {
  const maximo = Math.max(0, ...valores);
  return maximo === 0 ? null : valores.indexOf(maximo);
};

const somaDoGrupo = (
  meses: readonly ResultadoDoMes[],
  grupo: Grupo,
  campo: 'liquidaCentavos',
): number =>
  meses
    .filter((m) => m.mes >= mesDaData(grupo.de) && m.mes <= mesDaData(grupo.ate))
    .reduce((soma, m) => soma + m[campo], 0);

/** Os 9 blocos de gráfico da tela de Relatórios. Cada um lê do dono pelo `FontesDosRelatorios`. */
@Injectable()
export class BlocosDosRelatorios {
  constructor(
    private readonly fontes: FontesDosRelatorios,
    private readonly financeiro: Financeiro,
    private readonly ocupacao: OcupacaoDasAulasNoPeriodo,
  ) {}

  async montar(chave: ChaveDeBloco, filtros: FiltrosDoRelatorio): Promise<Bloco> {
    const conteudo = await this.conteudo(chave, filtros);
    return {
      chave,
      titulo: BLOCOS[chave].titulo,
      destaque: null,
      destaqueTexto: null,
      vazio: conteudo.series.every((serie) => serie.valores.every((valor) => valor === 0)),
      ...conteudo,
    };
  }

  private conteudo(chave: ChaveDeBloco, filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    switch (chave) {
      case 'receita-liquida':
        return this.receitaLiquida(filtros);
      case 'frequencia-por-dia':
        return this.frequenciaPorDia(filtros);
      case 'alunos-por-plano':
        return this.alunosPorPlano(filtros);
      case 'adesoes-e-cancelamentos':
        return this.adesoes(filtros);
      case 'taxa-de-renovacao':
        return this.renovacao(filtros);
      case 'inadimplencia':
        return this.inadimplencia(filtros);
      case 'ocupacao-das-aulas':
        return this.ocupacaoDasAulas(filtros);
      case 'mapa-de-calor':
        return this.mapaDeCalor(filtros);
      case 'receita-por-origem':
        return this.receitaPorOrigem(filtros);
    }
  }

  private grupos(filtros: FiltrosDoRelatorio): Grupo[] {
    return agrupar(this.fontes.limites(filtros), filtros.agrupar, this.fontes.hoje());
  }

  private async receitaLiquida(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const grupos = this.grupos(filtros);
    const { de, ate } = this.fontes.limites(filtros);
    const meses = await this.financeiro.porMes({ de, ate }, filtroDoFinanceiro(filtros));
    const valores = grupos.map((grupo) => somaDoGrupo(meses, grupo, 'liquidaCentavos'));
    const total = valores.reduce((soma, valor) => soma + valor, 0);
    const ultimo = valores.at(-1);
    return {
      titulo: `Receita líquida por ${POR_GRUPO[filtros.agrupar]}`,
      subtitulo: `${reaisSemCentavos(total)} no período`,
      grafico: 'barras',
      formato: 'brl',
      categorias: grupos.map((grupo) => grupo.rotulo),
      series: [{ nome: 'Receita líquida', valores }],
      destaque: ultimo === undefined ? null : valores.length - 1,
      destaqueTexto: ultimo === undefined ? null : String(Math.round(ultimo / 100)),
    };
  }

  /** Média de check-ins por dia encerrado de cada dia da semana, no período. */
  private async frequenciaPorDia(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de } = this.fontes.limites(filtros);
    const fim = this.fontes.ultimoDiaEncerrado(filtros);
    const ocorrencias = new Array<number>(7).fill(0);
    for (let dia = de; dia <= fim; dia = somarDias(dia, 1)) {
      const indice = indiceNaSemana(dia);
      ocorrencias[indice] = (ocorrencias[indice] ?? 0) + 1;
    }
    const totais = new Array<number>(7).fill(0);
    for (const entrada of await this.fontes.entradas(filtros, de, fim)) {
      const indice = indiceNaSemana(entrada.dia);
      totais[indice] = (totais[indice] ?? 0) + 1;
    }
    const medias = totais.map((total, i) =>
      ocorrencias[i] ? Math.round(total / (ocorrencias[i] as number)) : 0,
    );
    const destaque = indiceDoMaior(medias);
    return {
      subtitulo: 'Média de check-ins por dia',
      grafico: 'barras',
      formato: 'inteiro',
      categorias: [...DIAS_DA_SEMANA],
      series: [{ nome: 'Média de check-ins', valores: medias }],
      destaque,
      destaqueTexto: destaque === null ? null : String(medias[destaque]),
      vazio: destaque === null,
    };
  }

  /** Retrato de hoje: alunos com contrato ativo ou em tolerância, pelo plano. */
  private async alunosPorPlano(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const base = await this.financeiro.baseDeAlunos(filtroDoFinanceiro(filtros));
    const porPlano = new Map<string, Set<string>>();
    for (const contrato of base.contratos) {
      const alunos = porPlano.get(contrato.planoNome) ?? new Set<string>();
      porPlano.set(contrato.planoNome, alunos.add(contrato.alunoId));
    }
    let itens = [...porPlano]
      .map(([nome, alunos]) => ({ nome, total: alunos.size }))
      .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
    if (itens.length > PLANOS_NA_ROSCA) {
      const resto = itens.slice(PLANOS_NA_ROSCA - 1);
      itens = [
        ...itens.slice(0, PLANOS_NA_ROSCA - 1),
        { nome: 'Outros', total: resto.reduce((soma, item) => soma + item.total, 0) },
      ];
    }
    return {
      subtitulo: `${base.ativos} ${base.ativos === 1 ? 'aluno ativo' : 'alunos ativos'}`,
      grafico: 'rosca',
      formato: 'inteiro',
      categorias: itens.map((item) => item.nome),
      series: [{ nome: 'Alunos', valores: itens.map((item) => item.total) }],
    };
  }

  private async adesoes(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const hoje = this.fontes.hoje();
    const grupos = this.grupos(filtros);
    const contratos = await this.fontes.contratosDoFiltro(filtros);
    const contagens = grupos.map((g) =>
      contarAdesoes(contratos, { de: g.de, ate: menor(g.ate, hoje) }),
    );
    const saldo = contagens.reduce((soma, c) => soma + saldoDeAdesoes(c.novas, c.encerramentos), 0);
    const medio = grupos.length === 0 ? 0 : Math.round(saldo / grupos.length);
    return {
      subtitulo: `Saldo de ${medio > 0 ? '+' : ''}${medio} ${Math.abs(medio) === 1 ? 'aluno' : 'alunos'} por ${POR_GRUPO[filtros.agrupar]}`,
      grafico: 'barras-duplas',
      formato: 'inteiro',
      categorias: grupos.map((grupo) => grupo.rotulo),
      series: [
        { nome: 'Adesões', valores: contagens.map((c) => c.novas) },
        { nome: 'Cancelamentos', valores: contagens.map((c) => c.encerramentos) },
      ],
    };
  }

  private async renovacao(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const grupos = this.grupos(filtros);
    const { de, ate } = this.fontes.limites(filtros);
    const [contratos, renovacoes] = [
      await this.fontes.contratosDoFiltro(filtros),
      // O término do grupo corrente vai até o fim do mês, mesmo que ainda não tenha chegado.
      await this.fontes.renovacoes({ de, ate }),
    ];
    // Grupo sem contrato com término não tem taxa: fica fora do gráfico.
    const comTaxa = grupos.flatMap((grupo) => {
      const taxa = taxaDeRenovacao(contarRenovacoes(contratos, renovacoes, grupo));
      return taxa === null ? [] : [{ grupo, taxa }];
    });
    const ultimo = comTaxa.at(-1);
    return {
      subtitulo: ultimo
        ? `${Math.round(ultimo.taxa / 100)}% em ${ultimo.grupo.extenso}`
        : 'Nenhum contrato com término no período',
      grafico: 'linha',
      formato: 'pontos-base',
      categorias: comTaxa.map((item) => item.grupo.rotulo),
      series: [{ nome: 'Taxa de renovação', valores: comTaxa.map((item) => item.taxa) }],
      vazio: comTaxa.length === 0,
    };
  }

  private async inadimplencia(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const grupos = this.grupos(filtros);
    const pontos = await this.fontes.inadimplenciaPorGrupo(filtros, grupos);
    const ultimo = pontos.at(-1);
    const grupo = grupos.at(-1);
    return {
      subtitulo:
        ultimo && grupo
          ? `${formatarPercentual(pontosBase(ultimo.pontosBase))} em ${grupo.extenso}, ${ultimo.emAtraso} ${ultimo.emAtraso === 1 ? 'aluno' : 'alunos'}`
          : 'Sem dados no período',
      grafico: 'linha',
      formato: 'pontos-base',
      categorias: grupos.map((g) => g.rotulo),
      series: [{ nome: 'Inadimplência', valores: pontos.map((p) => p.pontosBase) }],
      vazio: pontos.every((p) => p.ativos === 0),
    };
  }

  /** Os últimos 7 dias do período (até hoje): as cinco aulas mais ocupadas. */
  private async ocupacaoDasAulas(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ateHoje } = this.fontes.limites(filtros);
    const inicio = maior(de, somarDias(ateHoje, -6));
    const { aulas } =
      inicio > ateHoje ? { aulas: [] } : await this.ocupacao.doPeriodo(inicio, ateHoje);
    const maiores = [...aulas]
      .sort(
        (a, b) =>
          (b.ocupacaoPontosBase ?? 0) - (a.ocupacaoPontosBase ?? 0) ||
          a.nome.localeCompare(b.nome, 'pt-BR'),
      )
      .slice(0, AULAS_NO_BLOCO);
    return {
      subtitulo: 'Média da semana, módulo Aulas',
      grafico: 'barras-horizontais',
      formato: 'porcento',
      categorias: maiores.map((aula) => aula.nome),
      series: [
        {
          nome: 'Ocupação',
          valores: maiores.map((aula) => Math.round((aula.ocupacaoPontosBase ?? 0) / 100)),
        },
      ],
      vazio: maiores.length === 0,
    };
  }

  private async mapaDeCalor(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ateHoje } = this.fontes.limites(filtros);
    const grade = TURNOS.map(() => new Array<number>(7).fill(0));
    for (const entrada of await this.fontes.entradas(filtros, de, ateHoje)) {
      const linha = grade[turnoDaHora(entrada.hora)] as number[];
      const coluna = indiceNaSemana(entrada.dia);
      linha[coluna] = (linha[coluna] ?? 0) + 1;
    }
    return {
      subtitulo: 'Mais escuro, mais movimento',
      grafico: 'mapa-de-calor',
      formato: 'inteiro',
      categorias: [...DIAS_DA_SEMANA],
      series: TURNOS.map((nome, i) => ({ nome, valores: grade[i] as number[] })),
    };
  }

  /** O último mês do período que já começou. */
  private async receitaPorOrigem(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ate, ateHoje } = this.fontes.limites(filtros);
    const mes = mesDaData(ateHoje);
    const doMes = intervaloDoMes(mes);
    const intervalo = { de: maior(de, doMes.de), ate: menor(ate, doMes.ate) };
    const somas = await this.financeiro.receitaPorOrigem(intervalo, filtroDoFinanceiro(filtros));
    const itens = ORIGENS_DO_BLOCO.map(({ rotulo, origens }) => ({
      rotulo,
      centavos: somas
        .filter((soma) => origens.includes(soma.origem))
        .reduce((total, soma) => total + soma.centavos, 0) as Centavos,
    }))
      .filter((item) => item.centavos > 0)
      .sort((a, b) => b.centavos - a.centavos);
    return {
      subtitulo: rotuloDoMes(mes),
      grafico: 'rosca',
      formato: 'porcento',
      categorias: itens.map((item) => item.rotulo),
      series: [
        {
          nome: 'Participação',
          valores: porcentagensInteiras(itens.map((item) => item.centavos)),
        },
      ],
      vazio: itens.length === 0,
    };
  }
}

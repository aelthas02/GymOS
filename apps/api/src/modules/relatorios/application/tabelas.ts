import { Injectable } from '@nestjs/common';
import { Frequencia } from '../../acesso/application/frequencia';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import { diasEntre, somarDias } from '../../alunos/domain/datas';
import { AgendaDasAulas } from '../../aulas/application/agenda';
import { OcupacaoDasAulasNoPeriodo } from '../../aulas/application/leituras';
import { Parcelas } from '../../cobranca/application/parcelas';
import { Financeiro, type ResultadoDoMes } from '../../financeiro/application/financeiro';
import { RepositorioDeFuncionarios } from '../../funcionarios/application/portas';
import { CARGOS } from '../../funcionarios/domain/funcionario';
import { Lancamentos } from '../../financeiro/application/lancamentos';
import { mesDaData, rotuloDoMes } from '../../financeiro/domain/financeiro';
import { RepositorioDePedidos } from '../../loja/application/portas';
import { Leads } from '../../leads/application/leads';
import {
  ORIGENS_DO_LEAD,
  ROTULO_DA_ORIGEM,
  ROTULO_DA_SITUACAO_DO_LEAD,
} from '../../leads/domain/lead';
import { type DataCivil, dataCivilEm, FUSO_PADRAO } from '../../platform/domain/relogio';
import { RepositorioDeAvaliacoes } from '../../saude/application/portas';
import { type ChaveDeTabela, TABELAS } from '../domain/catalogo';
import {
  contarAdesoes,
  contarRenovacoes,
  alunosAtivosNoDia,
  saldoDeAdesoes,
  taxaDeRenovacao,
} from '../domain/formulas';
import {
  agrupar,
  DIAS_DA_SEMANA,
  type Grupo,
  indiceNaSemana,
  nomeDoMes,
  ROTULO_DO_AGRUPAMENTO,
  TURNOS,
  turnoDaHora,
} from '../domain/periodos';
import { filtroDoFinanceiro, FontesDosRelatorios, menor } from './fontes';
import type {
  CelulaDoRelatorio,
  ColunaDoRelatorio,
  FiltrosDoRelatorio,
  LinhaDoRelatorio,
  Tabela,
  TipoDeColunaDoRelatorio,
} from './resultados';

/** Sem entrada há mais de tantos dias, o aluno ativo entra no relatório de ausências. */
export const DIAS_PARA_CONTAR_AUSENCIA = 7;

type Conteudo = Pick<Tabela, 'subtitulo' | 'colunas' | 'linhas'> &
  Partial<Pick<Tabela, 'titulo' | 'total' | 'aviso'>>;

const coluna = (
  chave: string,
  rotulo: string,
  tipo: TipoDeColunaDoRelatorio = 'texto',
): ColunaDoRelatorio => ({ chave, rotulo, tipo });

const linha = (
  id: string,
  celulas: Record<string, CelulaDoRelatorio>,
  detalhe: LinhaDoRelatorio['detalhe'] = null,
): LinhaDoRelatorio => ({ id, celulas, detalhe });

const soma = <T>(itens: readonly T[], valor: (item: T) => number): number =>
  itens.reduce((total, item) => total + valor(item), 0);

const ROTULO_DA_ORIGEM_DO_PAGAMENTO: Readonly<Record<string, string>> = {
  mensalidade: 'Mensalidade',
  plano: 'Plano',
  loja: 'Loja',
  personal: 'Personal',
  nutricao: 'Nutrição',
  aula_avulsa: 'Aula avulsa',
};

const ROTULO_DA_FORMA: Readonly<Record<string, string>> = {
  pix: 'PIX',
  cartao: 'Cartão',
  cartao_credito: 'Cartão de crédito',
  cartao_debito: 'Cartão de débito',
  boleto: 'Boleto',
  dinheiro: 'Dinheiro',
  link: 'Link de pagamento',
};

const ROTULO_DA_CATEGORIA: Readonly<Record<string, string>> = {
  aluguel: 'Aluguel',
  contas: 'Contas',
  outros: 'Outros',
};

const ROTULO_DO_METODO: Readonly<Record<string, string>> = {
  facial: 'Reconhecimento facial',
  biometria: 'Biometria',
  qr_code: 'QR Code',
  manual: 'Manual',
};

/** As tabelas dos Relatórios: a principal de cada tipo, o "Detalhar" e os "Relatórios prontos". */
@Injectable()
export class TabelasDosRelatorios {
  constructor(
    private readonly fontes: FontesDosRelatorios,
    private readonly financeiro: Financeiro,
    private readonly lancamentos: Lancamentos,
    private readonly frequencia: Frequencia,
    private readonly alunos: RepositorioDeAlunos,
    private readonly parcelas: Parcelas,
    private readonly agenda: AgendaDasAulas,
    private readonly ocupacao: OcupacaoDasAulasNoPeriodo,
    private readonly pedidos: RepositorioDePedidos,
    private readonly leads: Leads,
    private readonly avaliacoes: RepositorioDeAvaliacoes,
    private readonly funcionarios: RepositorioDeFuncionarios,
  ) {}

  async montar(chave: ChaveDeTabela, filtros: FiltrosDoRelatorio): Promise<Tabela> {
    const conteudo = await this.conteudo(chave, filtros);
    return { chave, titulo: TABELAS[chave].titulo, total: null, aviso: null, ...conteudo };
  }

  private conteudo(chave: ChaveDeTabela, filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    switch (chave) {
      case 'financeiro-por-mes':
        return this.financeiroPorMes(filtros);
      case 'lancamentos':
        return this.lancamentosDoPeriodo(filtros);
      case 'receita-e-despesas':
        return this.receitaEDespesas(filtros);
      case 'fluxo-de-caixa':
        return this.fluxoDeCaixa(filtros);
      case 'inadimplencia':
        return this.inadimplentes(filtros);
      case 'comissoes':
        return this.comissoes(filtros);
      case 'adesoes-e-cancelamentos':
        return this.adesoes(filtros);
      case 'retencao-e-renovacao':
        return this.retencao(filtros);
      case 'alunos-em-risco':
        return this.alunosEmRisco(filtros);
      case 'aniversariantes':
        return this.aniversariantes(filtros);
      case 'checkins-por-horario':
        return this.checkinsPorHorario(filtros);
      case 'mapa-de-calor':
        return this.mapaDeCalor(filtros);
      case 'ausencias':
        return this.ausencias(filtros);
      case 'uso-da-catraca':
        return this.usoDaCatraca(filtros);
      case 'aulas-por-professor':
        return this.aulasPorProfessor(filtros);
      case 'ocupacao-por-aula':
        return this.ocupacaoPorAula(filtros);
      case 'lista-de-espera':
        return this.listaDeEspera(filtros);
      case 'avaliacoes':
        return this.avaliacoesDoPeriodo(filtros);
      case 'funil-de-leads':
        return this.funilDeLeads(filtros);
      case 'aulas-experimentais':
        return this.aulasExperimentais(filtros);
      case 'vendas-da-loja':
        return this.vendasDaLoja(filtros);
      case 'receita-por-origem':
        return this.receitaPorOrigem(filtros);
    }
  }

  private grupos(filtros: FiltrosDoRelatorio): Grupo[] {
    return agrupar(this.fontes.limites(filtros), filtros.agrupar, this.fontes.hoje());
  }

  private async porGrupo(
    filtros: FiltrosDoRelatorio,
  ): Promise<{ grupo: Grupo; meses: ResultadoDoMes[] }[]> {
    const { de, ate } = this.fontes.limites(filtros);
    const meses = await this.financeiro.porMes({ de, ate }, filtroDoFinanceiro(filtros));
    return this.grupos(filtros).map((grupo) => ({
      grupo,
      meses: meses.filter((m) => m.mes >= mesDaData(grupo.de) && m.mes <= mesDaData(grupo.ate)),
    }));
  }

  // --- financeiro ----------------------------------------------------------------------------

  private async financeiroPorMes(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const grupos = await this.porGrupo(filtros);
    const linhas = grupos.map(({ grupo, meses }) =>
      linha(
        grupo.de,
        {
          periodo: grupo.rotulo,
          bruta: soma(meses, (m) => m.brutaCentavos),
          taxas: soma(meses, (m) => m.taxasCentavos),
          despesas: soma(meses, (m) => m.despesasCentavos),
          liquida: soma(meses, (m) => m.liquidaCentavos),
        },
        { de: grupo.de, ate: grupo.ate },
      ),
    );
    const totalDe = (chave: string): number => soma(linhas, (l) => Number(l.celulas[chave]));
    const rotulo = ROTULO_DO_AGRUPAMENTO[filtros.agrupar];
    return {
      titulo: `Relatório financeiro por ${rotulo.toLowerCase()}`,
      subtitulo: 'Clique em Detalhar para ver cada lançamento.',
      colunas: [
        coluna('periodo', rotulo),
        coluna('bruta', 'Bruta (R$)', 'reais'),
        coluna('taxas', 'Taxas (R$)', 'reais'),
        coluna('despesas', 'Despesas (R$)', 'reais'),
        coluna('liquida', 'Líquida (R$)', 'reais'),
      ],
      linhas,
      total: {
        periodo: 'Total',
        bruta: totalDe('bruta'),
        taxas: totalDe('taxas'),
        despesas: totalDe('despesas'),
        liquida: totalDe('liquida'),
      },
    };
  }

  /** Cada lançamento que forma a receita líquida: pagamentos, avulsos, folha e taxas. */
  private async lancamentosDoPeriodo(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ate } = this.fontes.limites(filtros);
    const pagamentos = await this.financeiro.pagamentosDetalhados(
      { de, ate },
      filtroDoFinanceiro(filtros),
    );
    const avulsos = (await this.lancamentos.listar(de, ate)).filter(
      (l) => !filtros.unidadeId || l.unidadeId === filtros.unidadeId,
    );
    const meses = await this.financeiro.porMes({ de, ate }, filtroDoFinanceiro(filtros));
    const resumos = await this.alunos.resumos(
      pagamentos.flatMap((p) => (p.alunoId ? [p.alunoId] : [])),
    );
    const registro = (
      id: string,
      data: string,
      tipo: string,
      descricao: string,
      categoria: string,
      valor: number,
    ): LinhaDoRelatorio => linha(id, { data, tipo, descricao, categoria, valor });
    const linhas = [
      ...pagamentos.map((p, i) => {
        const origem = ROTULO_DA_ORIGEM_DO_PAGAMENTO[p.origem] ?? p.origem;
        const aluno = p.alunoId ? resumos.get(p.alunoId)?.nome : undefined;
        return registro(
          `pagamento-${i}`,
          dataCivilEm(p.confirmadoEm, FUSO_PADRAO),
          'Receita',
          aluno ? `${origem}: ${aluno}` : origem,
          ROTULO_DA_FORMA[p.forma] ?? p.forma,
          p.valorCentavos,
        );
      }),
      ...avulsos.map((l) => {
        const categoria = ROTULO_DA_CATEGORIA[l.categoria] ?? l.categoria;
        return registro(
          l.id,
          l.data,
          l.tipo === 'receita' ? 'Receita' : 'Despesa',
          l.descricao ?? categoria,
          categoria,
          l.tipo === 'receita' ? l.valorCentavos : -l.valorCentavos,
        );
      }),
      ...meses.flatMap((m) => [
        ...(m.folhaCentavos > 0
          ? [
              registro(
                `folha-${m.mes}`,
                m.ate,
                'Despesa',
                `Folha de ${rotuloDoMes(m.mes)}`,
                'Folha',
                -m.folhaCentavos,
              ),
            ]
          : []),
        ...(m.taxasCentavos > 0
          ? [
              registro(
                `taxas-${m.mes}`,
                m.ate,
                'Taxa',
                `Taxas dos pagamentos de ${rotuloDoMes(m.mes)}`,
                'Taxas',
                -m.taxasCentavos,
              ),
            ]
          : []),
      ]),
    ].sort((a, b) => String(a.celulas['data']).localeCompare(String(b.celulas['data'])));
    return {
      subtitulo: 'Receitas entram com valor positivo; despesas, folha e taxas, negativo.',
      colunas: [
        coluna('data', 'Data', 'data'),
        coluna('tipo', 'Tipo'),
        coluna('descricao', 'Descrição'),
        coluna('categoria', 'Forma ou categoria'),
        coluna('valor', 'Valor', 'brl'),
      ],
      linhas,
      total: {
        data: null,
        tipo: 'Líquida',
        descricao: null,
        categoria: null,
        valor: soma(linhas, (l) => Number(l.celulas['valor'])),
      },
    };
  }

  private async receitaEDespesas(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const linhas = (await this.porGrupo(filtros)).map(({ grupo, meses }) => {
      const receita = soma(meses, (m) => m.brutaCentavos);
      const despesas = soma(meses, (m) => m.despesasCentavos);
      return linha(grupo.de, {
        periodo: grupo.rotulo,
        receita,
        folha: soma(meses, (m) => m.folhaCentavos),
        despesas,
        resultado: receita - despesas,
      });
    });
    return {
      subtitulo: 'Receita bruta menos despesas (a folha está dentro das despesas; taxas à parte).',
      colunas: [
        coluna('periodo', ROTULO_DO_AGRUPAMENTO[filtros.agrupar]),
        coluna('receita', 'Receita bruta', 'brl'),
        coluna('despesas', 'Despesas', 'brl'),
        coluna('folha', 'Sendo folha', 'brl'),
        coluna('resultado', 'Resultado', 'brl'),
      ],
      linhas,
    };
  }

  private async fluxoDeCaixa(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    let acumulado = 0;
    const linhas = (await this.porGrupo(filtros)).map(({ grupo, meses }) => {
      const entradas = soma(meses, (m) => m.brutaCentavos - m.taxasCentavos);
      const saidas = soma(meses, (m) => m.despesasCentavos);
      acumulado += entradas - saidas;
      return linha(grupo.de, {
        periodo: grupo.rotulo,
        entradas,
        saidas,
        saldo: entradas - saidas,
        acumulado,
      });
    });
    return {
      subtitulo: 'Entradas já sem as taxas; o acumulado começa em zero no início do período.',
      colunas: [
        coluna('periodo', ROTULO_DO_AGRUPAMENTO[filtros.agrupar]),
        coluna('entradas', 'Entradas', 'brl'),
        coluna('saidas', 'Saídas', 'brl'),
        coluna('saldo', 'Saldo', 'brl'),
        coluna('acumulado', 'Acumulado', 'brl'),
      ],
      linhas,
    };
  }

  private async inadimplentes(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const alunos = await this.fontes.alunosDoFiltro(filtros);
    const linhas = (await this.parcelas.pendencias())
      .flatMap((item) =>
        item.tipo === 'mensalidade_em_atraso' && (!alunos || alunos.has(item.alunoId))
          ? [item]
          : [],
      )
      .sort((a, b) => b.diasDeAtraso - a.diasDeAtraso)
      .map((item) =>
        linha(item.parcelaId, {
          aluno: item.alunoNome,
          vencimento: item.vencimento,
          dias: item.diasDeAtraso,
          saldo: item.saldoCentavos,
        }),
      );
    return {
      subtitulo: 'Parcelas vencidas hoje. Inadimplência = alunos em atraso ÷ alunos ativos.',
      colunas: [
        coluna('aluno', 'Aluno'),
        coluna('vencimento', 'Vencimento', 'data'),
        coluna('dias', 'Dias de atraso', 'inteiro'),
        coluna('saldo', 'Em aberto', 'brl'),
      ],
      linhas,
      total: {
        aluno: 'Total',
        vencimento: null,
        dias: null,
        saldo: soma(linhas, (l) => Number(l.celulas['saldo'])),
      },
    };
  }

  private async receitaPorOrigem(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ate } = this.fontes.limites(filtros);
    const somas = (
      await this.financeiro.receitaPorOrigem({ de, ate }, filtroDoFinanceiro(filtros))
    ).sort((a, b) => b.centavos - a.centavos);
    return {
      subtitulo: 'Pagamentos recebidos no período, já sem os estornos.',
      colunas: [coluna('origem', 'Origem'), coluna('receita', 'Receita', 'brl')],
      linhas: somas.map((item) =>
        linha(item.origem, {
          origem: ROTULO_DA_ORIGEM_DO_PAGAMENTO[item.origem] ?? item.origem,
          receita: item.centavos,
        }),
      ),
      total: { origem: 'Total', receita: soma(somas, (item) => item.centavos) },
    };
  }

  /**
   * Regra mínima de comissão (E7): cada funcionário tem um percentual (Equipe, `comissaoPontosBase`)
   * sobre a receita que o Financeiro lhe atribui no período (aulas rateadas, personal e nutrição).
   */
  private async comissoes(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ate } = this.fontes.limites(filtros);
    const itens = (await this.financeiro.comissoes({ de, ate }, filtroDoFinanceiro(filtros))).sort(
      (a, b) => b.comissaoCentavos - a.comissaoCentavos || a.nome.localeCompare(b.nome, 'pt-BR'),
    );
    const nomeDoCargo = (cargo: string, descricao: string | null): string =>
      descricao ?? CARGOS.find((c) => c.chave === cargo)?.nome ?? cargo;
    return {
      subtitulo:
        'Comissão = percentual do funcionário × receita atribuída a ele (aulas, personal e nutrição).',
      colunas: [
        coluna('funcionario', 'Funcionário'),
        coluna('cargo', 'Cargo'),
        coluna('receita', 'Receita gerada', 'brl'),
        coluna('percentual', 'Comissão (%)', 'pontos-base'),
        coluna('comissao', 'Comissão', 'brl'),
      ],
      linhas: itens.map((item) =>
        linha(item.funcionarioId, {
          funcionario: item.nome,
          cargo: nomeDoCargo(item.cargo, item.cargoDescricao),
          receita: item.receitaCentavos,
          percentual: item.comissaoPontosBase,
          comissao: item.comissaoCentavos,
        }),
      ),
      total: {
        funcionario: 'Total',
        cargo: null,
        receita: soma(itens, (item) => item.receitaCentavos),
        percentual: null,
        comissao: soma(itens, (item) => item.comissaoCentavos),
      },
    };
  }

  // --- alunos --------------------------------------------------------------------------------

  private async adesoes(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const hoje = this.fontes.hoje();
    const contratos = await this.fontes.contratosDoFiltro(filtros);
    const linhas = this.grupos(filtros).map((grupo) => {
      const ate = menor(grupo.ate, hoje);
      const { novas, encerramentos } = contarAdesoes(contratos, { de: grupo.de, ate });
      return linha(grupo.de, {
        periodo: grupo.rotulo,
        novas,
        encerramentos,
        saldo: saldoDeAdesoes(novas, encerramentos),
        ativos: alunosAtivosNoDia(contratos, ate).size,
      });
    });
    return {
      subtitulo: 'Saldo = novas adesões − encerramentos. Reativação não conta como adesão.',
      colunas: [
        coluna('periodo', ROTULO_DO_AGRUPAMENTO[filtros.agrupar]),
        coluna('novas', 'Novas adesões', 'inteiro'),
        coluna('encerramentos', 'Encerramentos', 'inteiro'),
        coluna('saldo', 'Saldo', 'inteiro'),
        coluna('ativos', 'Ativos no fim', 'inteiro'),
      ],
      linhas,
      total: {
        periodo: 'Total',
        novas: soma(linhas, (l) => Number(l.celulas['novas'])),
        encerramentos: soma(linhas, (l) => Number(l.celulas['encerramentos'])),
        saldo: soma(linhas, (l) => Number(l.celulas['saldo'])),
        ativos: null,
      },
    };
  }

  private async retencao(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ate } = this.fontes.limites(filtros);
    const contratos = await this.fontes.contratosDoFiltro(filtros);
    const renovacoes = await this.fontes.renovacoes({ de, ate });
    return {
      subtitulo: 'Taxa de renovação = contratos renovados ÷ contratos com término no período.',
      colunas: [
        coluna('periodo', ROTULO_DO_AGRUPAMENTO[filtros.agrupar]),
        coluna('termino', 'Com término', 'inteiro'),
        coluna('renovados', 'Renovados', 'inteiro'),
        coluna('taxa', 'Taxa de renovação', 'pontos-base'),
      ],
      linhas: this.grupos(filtros).map((grupo) => {
        const contagem = contarRenovacoes(contratos, renovacoes, grupo);
        return linha(grupo.de, {
          periodo: grupo.rotulo,
          termino: contagem.comTermino,
          renovados: contagem.renovados,
          taxa: taxaDeRenovacao(contagem),
        });
      }),
    };
  }

  private async alunosEmRisco(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const alunos = await this.fontes.alunosDoFiltro(filtros);
    const risco = [...(await this.frequencia.semTreinar())].filter(
      ([alunoId]) => !alunos || alunos.has(alunoId),
    );
    const resumos = await this.alunos.resumos(risco.map(([alunoId]) => alunoId));
    return {
      subtitulo: 'Alunos com alerta de frequência aberto hoje.',
      colunas: [coluna('aluno', 'Aluno'), coluna('dias', 'Dias sem treinar', 'inteiro')],
      linhas: risco
        .sort(([, a], [, b]) => (b ?? Number.MAX_SAFE_INTEGER) - (a ?? Number.MAX_SAFE_INTEGER))
        .map(([alunoId, dias]) =>
          linha(alunoId, { aluno: resumos.get(alunoId)?.nome ?? '', dias }),
        ),
    };
  }

  /** O mês do fim do período (até hoje). */
  private async aniversariantes(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { ateHoje } = this.fontes.limites(filtros);
    const alunos = await this.fontes.alunosDoFiltro(filtros);
    const lista = (await this.alunos.aniversariantesDoMes(ateHoje.slice(5, 7))).filter(
      (aluno) => !alunos || alunos.has(aluno.id),
    );
    return {
      subtitulo: `Aniversariantes de ${nomeDoMes(ateHoje)}.`,
      colunas: [coluna('aluno', 'Aluno'), coluna('dia', 'Dia', 'inteiro')],
      linhas: lista.map((aluno) => linha(aluno.id, { aluno: aluno.nome, dia: aluno.dia })),
    };
  }

  // --- frequência ----------------------------------------------------------------------------

  private async checkinsPorHorario(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de } = this.fontes.limites(filtros);
    const fim = this.fontes.ultimoDiaEncerrado(filtros);
    const dias = fim < de ? 0 : diasEntre(de, fim) + 1;
    const porHora = new Array<number>(24).fill(0);
    for (const entrada of await this.fontes.entradas(filtros, de, fim)) {
      porHora[entrada.hora] = (porHora[entrada.hora] ?? 0) + 1;
    }
    return {
      subtitulo: 'Entradas liberadas nos dias já encerrados do período.',
      colunas: [
        coluna('horario', 'Horário'),
        coluna('checkins', 'Check-ins', 'inteiro'),
        coluna('media', 'Média por dia', 'decimal'),
      ],
      linhas: porHora.flatMap((total, hora) =>
        total === 0
          ? []
          : [
              linha(String(hora), {
                horario: `${String(hora).padStart(2, '0')}h`,
                checkins: total,
                media: dias === 0 ? 0 : Math.round((total * 10) / dias) / 10,
              }),
            ],
      ),
    };
  }

  private async mapaDeCalor(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ateHoje } = this.fontes.limites(filtros);
    const grade = TURNOS.map(() => new Array<number>(7).fill(0));
    for (const entrada of await this.fontes.entradas(filtros, de, ateHoje)) {
      const doTurno = grade[turnoDaHora(entrada.hora)] as number[];
      const dia = indiceNaSemana(entrada.dia);
      doTurno[dia] = (doTurno[dia] ?? 0) + 1;
    }
    return {
      subtitulo: 'Check-ins por turno e dia da semana: manhã até 12h, tarde até 18h.',
      colunas: [
        coluna('turno', 'Turno'),
        ...DIAS_DA_SEMANA.map((dia, i) => coluna(`d${i}`, dia, 'inteiro')),
      ],
      linhas: TURNOS.map((turno, t) =>
        linha(turno, {
          turno,
          ...Object.fromEntries((grade[t] as number[]).map((total, i) => [`d${i}`, total])),
        }),
      ),
    };
  }

  private async ausencias(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const hoje = this.fontes.hoje();
    const ativos = alunosAtivosNoDia(await this.fontes.contratosDoFiltro(filtros), hoje);
    const ultimos = await this.frequencia.ultimosTreinos();
    const ausentes = [...ativos]
      .map((alunoId) => {
        const ultimo: DataCivil | null = ultimos.get(alunoId) ?? null;
        return { alunoId, ultimo, dias: ultimo ? diasEntre(ultimo, hoje) : null };
      })
      .filter((item) => item.dias === null || item.dias > DIAS_PARA_CONTAR_AUSENCIA)
      .sort((a, b) => (b.dias ?? Number.MAX_SAFE_INTEGER) - (a.dias ?? Number.MAX_SAFE_INTEGER));
    const resumos = await this.alunos.resumos(ausentes.map((item) => item.alunoId));
    return {
      subtitulo: `Alunos ativos sem treinar há mais de ${DIAS_PARA_CONTAR_AUSENCIA} dias (ou que nunca treinaram).`,
      colunas: [
        coluna('aluno', 'Aluno'),
        coluna('ultimo', 'Último treino', 'data'),
        coluna('dias', 'Dias sem treinar', 'inteiro'),
      ],
      linhas: ausentes.map((item) =>
        linha(item.alunoId, {
          aluno: resumos.get(item.alunoId)?.nome ?? '',
          ultimo: item.ultimo,
          dias: item.dias,
        }),
      ),
    };
  }

  private async usoDaCatraca(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ateHoje } = this.fontes.limites(filtros);
    const passagens = (await this.fontes.passagens(de, ateHoje)).filter(
      (p) => !filtros.unidadeId || p.unidadeId === filtros.unidadeId,
    );
    const metodos = [...new Set(passagens.map((p) => p.metodo))].sort();
    return {
      subtitulo: 'Passagens do período por forma de identificação.',
      colunas: [
        coluna('metodo', 'Identificação'),
        coluna('entradas', 'Entradas liberadas', 'inteiro'),
        coluna('saidas', 'Saídas', 'inteiro'),
        coluna('negados', 'Negados', 'inteiro'),
      ],
      linhas: metodos.map((metodo) => {
        const doMetodo = passagens.filter((p) => p.metodo === metodo);
        const liberadas = doMetodo.filter((p) => p.resultado !== 'negado');
        return linha(metodo, {
          metodo: ROTULO_DO_METODO[metodo] ?? metodo,
          entradas: liberadas.filter((p) => p.direcao === 'entrada').length,
          saidas: liberadas.filter((p) => p.direcao === 'saida').length,
          negados: doMetodo.length - liberadas.length,
        });
      }),
    };
  }

  // --- aulas ---------------------------------------------------------------------------------

  private async aulasPorProfessor(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ateHoje } = this.fontes.limites(filtros);
    const dadas = de > ateHoje ? [] : await this.agenda.entre(de, ateHoje);
    const porProfessor = new Map<string, { nome: string; aulas: number; presencas: number }>();
    for (const item of dadas) {
      const chave = item.professor?.id ?? 'sem-professor';
      const atual = porProfessor.get(chave) ?? {
        nome: item.professor?.nome ?? 'Sem professor',
        aulas: 0,
        presencas: 0,
      };
      atual.aulas += 1;
      atual.presencas += item.reservas.filter((r) => r.situacao === 'presente').length;
      porProfessor.set(chave, atual);
    }
    return {
      subtitulo: 'Aulas da grade no período e presenças marcadas nelas.',
      colunas: [
        coluna('professor', 'Professor'),
        coluna('aulas', 'Aulas', 'inteiro'),
        coluna('presencas', 'Presenças', 'inteiro'),
      ],
      linhas: [...porProfessor]
        .sort(([, a], [, b]) => b.aulas - a.aulas || a.nome.localeCompare(b.nome, 'pt-BR'))
        .map(([id, item]) =>
          linha(id, { professor: item.nome, aulas: item.aulas, presencas: item.presencas }),
        ),
    };
  }

  private async ocupacaoPorAula(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ateHoje } = this.fontes.limites(filtros);
    const { aulas } = de > ateHoje ? { aulas: [] } : await this.ocupacao.doPeriodo(de, ateHoje);
    return {
      subtitulo: 'Vagas ocupadas sobre vagas oferecidas nas aulas já começadas.',
      colunas: [
        coluna('aula', 'Aula'),
        coluna('tipo', 'Tipo'),
        coluna('ocupacao', 'Ocupação', 'pontos-base'),
      ],
      linhas: [...aulas]
        .sort((a, b) => (b.ocupacaoPontosBase ?? 0) - (a.ocupacaoPontosBase ?? 0))
        .map((aula) =>
          linha(aula.aulaId, {
            aula: aula.nome,
            tipo: aula.modalidade === 'luta' ? 'Luta' : 'Coletiva',
            ocupacao: aula.ocupacaoPontosBase,
          }),
        ),
    };
  }

  /** Quem ficou na fila: ainda esperando, ou tirado dela quando a presença fechou. */
  private async listaDeEspera(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ate } = this.fontes.limites(filtros);
    const linhas = (await this.agenda.entre(de, ate)).flatMap((item) => {
      const naFila = item.reservas.filter(
        (r) => r.situacao === 'na_fila' || r.motivoDoCancelamento === 'presenca_fechada',
      ).length;
      return naFila === 0
        ? []
        : [
            linha(`${item.aula.id}-${item.data}`, {
              data: item.data,
              aula: item.aula.nome,
              horario: item.horario,
              fila: naFila,
            }),
          ];
    });
    return {
      subtitulo: 'Aulas do período com alunos que ficaram na lista de espera.',
      colunas: [
        coluna('data', 'Data', 'data'),
        coluna('aula', 'Aula'),
        coluna('horario', 'Horário'),
        coluna('fila', 'Na espera', 'inteiro'),
      ],
      linhas,
    };
  }

  /** Só quem avaliou, quem foi avaliado e quando: nenhuma medida é decifrada aqui. */
  private async avaliacoesDoPeriodo(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ateHoje } = this.fontes.limites(filtros);
    const alunos = await this.fontes.alunosDoFiltro(filtros);
    const lista =
      de > ateHoje
        ? []
        : (await this.avaliacoes.entre(de, ateHoje)).filter(
            (item) => !alunos || alunos.has(item.alunoId),
          );
    const resumos = await this.alunos.resumos(lista.map((item) => item.alunoId));
    const avaliadores = new Map<string, string>();
    for (const id of new Set(lista.map((item) => item.avaliadorId))) {
      avaliadores.set(id, (await this.funcionarios.porId(id))?.nome ?? 'Funcionário removido');
    }
    return {
      subtitulo: 'Avaliações físicas registradas no período, da mais recente para a mais antiga.',
      colunas: [
        coluna('data', 'Data', 'data'),
        coluna('aluno', 'Aluno'),
        coluna('avaliador', 'Avaliador'),
        coluna('app', 'Visível no app'),
      ],
      linhas: lista.map((item) =>
        linha(item.id, {
          data: item.data,
          aluno: resumos.get(item.alunoId)?.nome ?? '',
          avaliador: avaliadores.get(item.avaliadorId) ?? '',
          app: item.mostrarNoApp ? 'Sim' : 'Não',
        }),
      ),
      total: { data: null, aluno: `${lista.length} avaliações`, avaliador: null, app: null },
    };
  }

  // --- vendas --------------------------------------------------------------------------------

  private leadsDoPeriodo(filtros: FiltrosDoRelatorio) {
    const { de, ate } = this.fontes.limites(filtros);
    // 00:00 de São Paulo (-03:00 fixo) do primeiro dia até o dia seguinte ao último.
    return this.leads.criadosEntre(
      new Date(`${de}T03:00:00.000Z`),
      new Date(`${somarDias(ate, 1)}T03:00:00.000Z`),
    );
  }

  private async funilDeLeads(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const leads = await this.leadsDoPeriodo(filtros);
    const resumo = (id: string, origem: string, doGrupo: typeof leads): LinhaDoRelatorio => {
      const com = (situacao: string): number =>
        doGrupo.filter((lead) => lead.situacao === situacao).length;
      return linha(id, {
        origem,
        total: doGrupo.length,
        novos: com('novo'),
        respondidos: com('respondido'),
        convertidos: com('convertido'),
        perdidos: com('perdido'),
        conversao:
          doGrupo.length === 0 ? null : Math.round((com('convertido') * 10_000) / doGrupo.length),
      });
    };
    return {
      subtitulo:
        'Leads criados no período, pela situação de hoje. Conversão = convertidos ÷ leads.',
      colunas: [
        coluna('origem', 'Origem'),
        coluna('total', 'Leads', 'inteiro'),
        coluna('novos', 'Novos', 'inteiro'),
        coluna('respondidos', 'Respondidos', 'inteiro'),
        coluna('convertidos', 'Convertidos', 'inteiro'),
        coluna('perdidos', 'Perdidos', 'inteiro'),
        coluna('conversao', 'Conversão', 'pontos-base'),
      ],
      linhas: ORIGENS_DO_LEAD.map((origem) =>
        resumo(
          origem,
          ROTULO_DA_ORIGEM[origem],
          leads.filter((lead) => lead.origem === origem),
        ),
      ),
      total: resumo('total', 'Total', leads).celulas,
    };
  }

  private async aulasExperimentais(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const leads = (await this.leadsDoPeriodo(filtros)).filter((lead) =>
      lead.interesse?.toLowerCase().includes('experimental'),
    );
    return {
      subtitulo: 'Leads do período que pediram aula experimental.',
      colunas: [
        coluna('data', 'Pedido em', 'data'),
        coluna('nome', 'Nome'),
        coluna('origem', 'Origem'),
        coluna('situacao', 'Situação'),
      ],
      linhas: leads.map((lead) =>
        linha(lead.id, {
          data: dataCivilEm(lead.criadoEm, FUSO_PADRAO),
          nome: lead.nome,
          origem: ROTULO_DA_ORIGEM[lead.origem],
          situacao: ROTULO_DA_SITUACAO_DO_LEAD[lead.situacao],
        }),
      ),
    };
  }

  private async vendasDaLoja(filtros: FiltrosDoRelatorio): Promise<Conteudo> {
    const { de, ate } = this.fontes.limites(filtros);
    const pedidos = (
      await this.pedidos.pagosEntre(
        new Date(`${de}T03:00:00.000Z`),
        new Date(`${somarDias(ate, 1)}T03:00:00.000Z`),
      )
    ).filter((pedido) => pedido.situacao !== 'cancelado');
    const produtos = new Map<string, { nome: string; quantidade: number; total: number }>();
    for (const item of pedidos.flatMap((pedido) => pedido.itens)) {
      const atual = produtos.get(item.produtoId) ?? { nome: item.nome, quantidade: 0, total: 0 };
      atual.quantidade += item.quantidade;
      atual.total += item.totalCentavos;
      produtos.set(item.produtoId, atual);
    }
    const linhas = [...produtos]
      .sort(([, a], [, b]) => b.total - a.total)
      .map(([id, p]) => linha(id, { produto: p.nome, quantidade: p.quantidade, total: p.total }));
    return {
      subtitulo: 'Itens de pedidos pagos no período, sem os cancelados, já com os descontos.',
      colunas: [
        coluna('produto', 'Produto'),
        coluna('quantidade', 'Unidades', 'inteiro'),
        coluna('total', 'Total', 'brl'),
      ],
      linhas,
      total: {
        produto: 'Total',
        quantidade: soma(linhas, (l) => Number(l.celulas['quantidade'])),
        total: soma(linhas, (l) => Number(l.celulas['total'])),
      },
    };
  }
}

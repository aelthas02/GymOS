import { Injectable } from '@nestjs/common';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { RepositorioDeAlunos, RepositorioDeContratos } from '../../alunos/application/portas';
import { somarDias } from '../../alunos/domain/datas';
import { Notificador } from '../../avisos/application/notificador';
import { RepositorioDeFuncionarios } from '../../funcionarios/application/portas';
import { Auditoria } from '../../platform/application/auditoria';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { Treinos } from '../../treinos/application/treinos';
import {
  type DadosDaMeta,
  type MedidaAtual,
  type MetaDoAluno,
  type ProgressoDaMeta,
  progressoDaMeta,
  TEXTO_DA_SITUACAO,
  type TipoDeMeta,
  TIPOS_DA_AVALIACAO,
  validarMeta,
} from '../domain/meta';
import { type PontoDaCarga, proximosPassos, validarPassos } from '../domain/proximos-passos';
import {
  comSinal,
  dataBr,
  diaEMes,
  fraseDaMeta,
  mesEAno,
  numero,
  ritmoPorMes,
  valorDaMeta,
} from '../domain/textos';
import type { DocumentoDoAcompanhamento, LinhaDaTabela, TabelaDoDocumento, Tom } from './documento';
import { NaoEncontradoError, SemConsentimentoError, SemPermissaoDeSaudeError } from './erros';
import {
  ArquivosDoAcompanhamento,
  type AvaliacoesLidas,
  GeradorDoPdfDoAcompanhamento,
  IdentidadeDaAcademia,
  type MedidasDaAvaliacao,
  type PdfGerado,
  RepositorioDeMetas,
  RepositorioDePdfs,
  SaudeDoAcompanhamento,
} from './portas';

export type Desempenho = Awaited<ReturnType<Treinos['desempenho']>>;

const CARGAS_NA_TABELA = 4;
const GERACOES_NA_LISTA = 10;
const SEMANAS_DA_VARIACAO = 4;

/** Quem pede e se pode ver dado de saúde (`saude:avaliacoes:ver`). */
export interface Leitor {
  usuarioId: string;
  veSaude: boolean;
}

const ehCorporal = (tipo: TipoDeMeta): boolean => TIPOS_DA_AVALIACAO.includes(tipo);

/** A meta de composição corporal fica oculta para quem não vê dado de saúde. */
const restrita = (meta: MetaDoAluno | null, leitor: Leitor): boolean =>
  meta !== null && ehCorporal(meta.tipo) && !leitor.veSaude;

export interface MetaComProgresso {
  meta: MetaDoAluno;
  progresso: ProgressoDaMeta;
}

export interface GeracaoDoPdf {
  id: string;
  geradoEm: Date;
  geradoPorNome: string;
  enviadoEm: Date | null;
}

export interface PdfPronto extends GeracaoDoPdf {
  nomeDoArquivo: string;
  url: string;
  expiraEm: Date;
}

/**
 * Acompanhamento do aluno no painel: a meta mensurável e o PDF de uma página com "Hoje", "Objetivo"
 * e "Próximos passos". Reaproveita o desempenho dos Treinos (índice, treinos no mês, sequência,
 * volume e cargas) e a avaliação física da Saúde, que só entra com o consentimento de dados de saúde
 * e com a leitura no log de acesso.
 */
@Injectable()
export class AcompanhamentoDoAluno {
  constructor(
    private readonly metas: RepositorioDeMetas,
    private readonly pdfs: RepositorioDePdfs,
    private readonly arquivos: ArquivosDoAcompanhamento,
    private readonly gerador: GeradorDoPdfDoAcompanhamento,
    private readonly identidade: IdentidadeDaAcademia,
    private readonly saude: SaudeDoAcompanhamento,
    private readonly treinos: Treinos,
    private readonly alunos: RepositorioDeAlunos,
    private readonly contratos: RepositorioDeContratos,
    private readonly funcionarios: RepositorioDeFuncionarios,
    private readonly notificador: Notificador,
    private readonly atividade: RegistroDeAtividade,
    private readonly auditoria: Auditoria,
    private readonly relogio: Relogio,
  ) {}

  // ---------- Meta ----------

  /** A meta com o progresso (a medida de hoje pode ler a avaliação: vai para o log) e os exercícios. */
  async meta(
    alunoId: string,
    leitor: Leitor,
  ): Promise<{ meta: MetaComProgresso | null; restrita: boolean; exercicios: string[] }> {
    await this.nomeDoAluno(alunoId);
    const [desempenho, ficha] = await Promise.all([
      this.treinos.desempenho(alunoId),
      this.treinos.fichaAtivaDoAluno(alunoId),
    ]);
    const daFicha = ficha?.treinos.flatMap((treino) => treino.exercicios.map((e) => e.nome)) ?? [];
    const exercicios = [
      ...new Set([...daFicha, ...desempenho.evolucoes.map((e) => e.exercicio)]),
    ].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    return { ...(await this.metaComDesempenho(alunoId, leitor, desempenho)), exercicios };
  }

  /**
   * A meta com o progresso, sobre um desempenho já calculado (Meus alunos). A de composição corporal
   * fica oculta sem `saude:avaliacoes:ver`; com ela, a medida de hoje lê a avaliação (vai para o log).
   */
  async metaComDesempenho(
    alunoId: string,
    leitor: Leitor,
    desempenho: Desempenho,
  ): Promise<{ meta: MetaComProgresso | null; restrita: boolean }> {
    const meta = await this.metas.doAluno(alunoId);
    if (!meta || restrita(meta, leitor)) {
      return { meta: null, restrita: meta !== null };
    }
    const atual = await this.medidaAtual(meta, alunoId, leitor.usuarioId, desempenho, null);
    return {
      meta: { meta, progresso: progressoDaMeta(meta, atual, this.hoje()) },
      restrita: false,
    };
  }

  /** O valor inicial sugerido: a última avaliação, a última carga ou a média semanal de treinos. */
  async valorInicial(
    alunoId: string,
    leitor: Leitor,
    tipo: TipoDeMeta,
    exercicio: string | null,
  ): Promise<MedidaAtual | null> {
    await this.nomeDoAluno(alunoId);
    if (ehCorporal(tipo) && !leitor.veSaude) {
      throw new SemPermissaoDeSaudeError();
    }
    const desempenho = await this.treinos.desempenho(alunoId);
    return this.medidaAtual({ tipo, exercicio }, alunoId, leitor.usuarioId, desempenho, null);
  }

  async definirMeta(
    executor: Leitor,
    alunoId: string,
    entrada: Parameters<typeof validarMeta>[0],
  ): Promise<MetaComProgresso> {
    const nome = await this.nomeDoAluno(alunoId);
    const dados = validarMeta(entrada, this.hoje());
    // Sem a permissão, não cria meta corporal nem troca uma que já existe.
    if (
      !executor.veSaude &&
      (ehCorporal(dados.tipo) || restrita(await this.metas.doAluno(alunoId), executor))
    ) {
      throw new SemPermissaoDeSaudeError();
    }
    if (ehCorporal(dados.tipo)) {
      const lidas = await this.saude.avaliacoes(alunoId, executor.usuarioId);
      if (lidas.situacao === 'sem_consentimento') {
        throw new SemConsentimentoError();
      }
    }
    const meta = await this.metas.salvar(alunoId, {
      ...dados,
      definidaPorId: executor.usuarioId,
      atualizadaEm: this.relogio.agora(),
    });
    await this.atividade.registrar(executor, {
      acao: 'definiu-meta-do-aluno',
      detalhe: `${nome}: ${fraseDaMeta(dados)}`,
    });
    const desempenho = await this.treinos.desempenho(alunoId);
    const atual = await this.medidaAtual(meta, alunoId, executor.usuarioId, desempenho, null);
    return { meta, progresso: progressoDaMeta(meta, atual, this.hoje()) };
  }

  async removerMeta(executor: Leitor, alunoId: string): Promise<void> {
    const nome = await this.nomeDoAluno(alunoId);
    if (restrita(await this.metas.doAluno(alunoId), executor)) {
      throw new SemPermissaoDeSaudeError();
    }
    if (await this.metas.remover(alunoId)) {
      await this.atividade.registrar(executor, {
        acao: 'definiu-meta-do-aluno',
        detalhe: `${nome}: meta removida`,
      });
    }
  }

  // ---------- PDF ----------

  /**
   * Antes de gerar: os próximos passos sugeridos pelas regras, o objetivo do cadastro (ponto de
   * partida do campo "Objetivo") e as gerações anteriores.
   */
  async previa(
    alunoId: string,
    leitor: Leitor,
  ): Promise<{
    passos: string[];
    objetivo: string | null;
    temMeta: boolean;
    geracoes: GeracaoDoPdf[];
  }> {
    await this.nomeDoAluno(alunoId);
    const desempenho = await this.treinos.desempenho(alunoId);
    const meta = await this.metas.doAluno(alunoId);
    const oculta = restrita(meta, leitor);
    const visivel = oculta ? null : meta;
    const lidas: AvaliacoesLidas | null =
      visivel && ehCorporal(visivel.tipo)
        ? await this.saude.avaliacoes(alunoId, leitor.usuarioId)
        : null;
    const passos = await this.passosSugeridos(alunoId, visivel, desempenho, lidas, leitor, oculta);
    return {
      passos,
      objetivo: await this.alunos.objetivos(alunoId),
      temMeta: meta !== null,
      geracoes: await this.geracoes(alunoId),
    };
  }

  async geracoes(alunoId: string): Promise<GeracaoDoPdf[]> {
    const pdfs = await this.pdfs.doAluno(alunoId, GERACOES_NA_LISTA);
    const nomes = new Map<string, string>();
    for (const id of new Set(pdfs.map((pdf) => pdf.geradoPorId))) {
      nomes.set(id, (await this.auditoria.autorDoUsuario(id))?.nome ?? 'Usuário removido');
    }
    return pdfs.map((pdf) => this.geracao(pdf, nomes.get(pdf.geradoPorId) ?? ''));
  }

  /**
   * Monta o PDF com os passos e o objetivo do professor, guarda, registra a geração e devolve a URL
   * assinada. Sem `objetivo` (campo ausente), vale o do cadastro; vazio, o PDF sai sem ele.
   */
  async gerarPdf(
    executor: Leitor,
    alunoId: string,
    passos: readonly string[],
    objetivo?: string | null,
  ): Promise<PdfPronto> {
    const nome = await this.nomeDoAluno(alunoId);
    const limpos = validarPassos(passos);
    const escolhido = objetivo === undefined ? await this.alunos.objetivos(alunoId) : objetivo;
    const documento = await this.documento(
      alunoId,
      nome,
      executor,
      limpos,
      escolhido?.trim() || null,
    );
    const conteudo = this.gerador.gerar(documento);
    const hoje = this.hoje();
    const nomeDoArquivo = `acompanhamento-${slug(nome)}-${hoje}.pdf`;
    const chave = await this.arquivos.guardar(nomeDoArquivo, conteudo);
    const pdf = await this.pdfs.criar({
      alunoId,
      geradoPorId: executor.usuarioId,
      geradoEm: this.relogio.agora(),
      chave,
      nomeDoArquivo,
      passos: limpos,
    });
    await this.atividade.registrar(executor, {
      acao: 'gerou-pdf-do-acompanhamento',
      detalhe: nome,
    });
    return this.pronto(pdf);
  }

  /** Baixar de novo uma geração (nova URL assinada). */
  async baixar(id: string): Promise<PdfPronto> {
    const pdf = await this.pdfs.porId(id);
    if (!pdf) {
      throw new NaoEncontradoError('PDF do acompanhamento');
    }
    return this.pronto(pdf);
  }

  /** "Enviar ao aluno": aviso no app (com push) que abre o PDF. Reenviar avisa de novo. */
  async enviarAoAluno(executor: Executor, id: string): Promise<GeracaoDoPdf> {
    const pdf = await this.pdfs.porId(id);
    if (!pdf) {
      throw new NaoEncontradoError('PDF do acompanhamento');
    }
    const nome = await this.nomeDoAluno(pdf.alunoId);
    const enviado = await this.pdfs.marcarEnviado(id, this.relogio.agora());
    await this.notificador.notificar({
      destinatario: { tipo: 'aluno', id: pdf.alunoId },
      tipo: 'ficha',
      titulo: 'Seu acompanhamento',
      texto: 'Seu professor enviou o PDF do seu acompanhamento.',
      link: `/acompanhamento/${id}`,
      push: true,
    });
    await this.atividade.registrar(executor, {
      acao: 'enviou-pdf-do-acompanhamento',
      detalhe: nome,
    });
    const autor = await this.auditoria.autorDoUsuario(pdf.geradoPorId);
    return this.geracao(enviado, autor?.nome ?? 'Usuário removido');
  }

  /** O PDF no app do aluno: só o dele e só depois de enviado. */
  async pdfDoAluno(alunoId: string, id: string): Promise<{ url: string; expiraEm: Date }> {
    const pdf = await this.pdfs.porId(id);
    if (!pdf || pdf.alunoId !== alunoId || !pdf.enviadoEm) {
      throw new NaoEncontradoError('PDF do acompanhamento');
    }
    return this.arquivos.url(pdf.chave);
  }

  // ---------- internos ----------

  private hoje(): DataCivil {
    return this.relogio.hojeEm(FUSO_PADRAO);
  }

  private async nomeDoAluno(alunoId: string): Promise<string> {
    const nome = await this.alunos.nome(alunoId);
    if (nome === null) {
      throw new NaoEncontradoError('Aluno');
    }
    return nome;
  }

  private geracao(pdf: PdfGerado, geradoPorNome: string): GeracaoDoPdf {
    return { id: pdf.id, geradoEm: pdf.geradoEm, geradoPorNome, enviadoEm: pdf.enviadoEm };
  }

  private async pronto(pdf: PdfGerado): Promise<PdfPronto> {
    const { url, expiraEm } = await this.arquivos.url(pdf.chave);
    const autor = await this.auditoria.autorDoUsuario(pdf.geradoPorId);
    return {
      ...this.geracao(pdf, autor?.nome ?? 'Usuário removido'),
      nomeDoArquivo: pdf.nomeDoArquivo,
      url,
      expiraEm,
    };
  }

  /**
   * A medida de hoje do tipo da meta. Avaliação: a última (dado de saúde, lida com log; `lidas`
   * evita ler duas vezes). Carga: o último registro do exercício. Frequência: a média semanal.
   */
  private async medidaAtual(
    meta: Pick<DadosDaMeta, 'tipo' | 'exercicio'>,
    alunoId: string,
    quem: string,
    desempenho: Desempenho,
    lidas: AvaliacoesLidas | null,
  ): Promise<MedidaAtual | null> {
    switch (meta.tipo) {
      case 'gordura':
      case 'peso':
      case 'massa_magra': {
        const avaliacoes = lidas ?? (await this.saude.avaliacoes(alunoId, quem));
        if (avaliacoes.situacao !== 'lida') {
          return null;
        }
        const decimos = medidaDaAvaliacao(avaliacoes.atual, meta.tipo);
        return decimos === null ? null : { valor: decimos / 10, dia: avaliacoes.atual.data };
      }
      case 'carga': {
        const nome = meta.exercicio ?? '';
        const ponto = desempenho.evolucoes.find((e) => e.exercicio === nome)?.pontos.at(-1);
        if (ponto) {
          return { valor: ponto.cargaKg, dia: ponto.dia };
        }
        const registro = (await this.treinos.historicoDeCarga(alunoId, nome)).registros.at(-1);
        return registro ? { valor: registro.cargaKg, dia: registro.dia } : null;
      }
      case 'frequencia':
        return { valor: mediaSemanal(desempenho), dia: this.hoje() };
    }
  }

  private async passosSugeridos(
    alunoId: string,
    meta: MetaDoAluno | null,
    desempenho: Desempenho,
    lidas: AvaliacoesLidas | null,
    leitor: Leitor,
    metaRestrita: boolean,
  ): Promise<string[]> {
    const hoje = this.hoje();
    const ficha = await this.treinos.fichaAtivaDoAluno(alunoId);
    const daFicha = new Set(
      ficha?.treinos.flatMap((treino) => treino.exercicios.map((e) => e.nome)) ?? [],
    );
    const ligada = await this.saude.ligada();
    const atual = meta
      ? await this.medidaAtual(meta, alunoId, leitor.usuarioId, desempenho, lidas)
      : null;
    return proximosPassos({
      hoje,
      mediaSemanal: mediaSemanal(desempenho),
      frequenciaEsperada:
        meta?.tipo === 'frequencia' ? meta.valorAlvo : (ficha?.frequenciaSemanal ?? null),
      cargas: desempenho.evolucoes
        .filter((evolucao) => daFicha.size === 0 || daFicha.has(evolucao.exercicio))
        .map((evolucao) => ({
          exercicio: evolucao.exercicio,
          pontos: evolucao.pontos.map(({ dia, cargaKg, rotulo }): PontoDaCarga => ({
            dia,
            cargaKg,
            rotulo,
          })),
        })),
      // O prazo da reavaliação vem da avaliação: só para quem vê dado de saúde.
      avaliacao: ligada && leitor.veSaude ? await this.saude.prazoDaAvaliacao(alunoId) : null,
      nutricao: ligada ? await this.saude.nutricao(alunoId, this.relogio.agora()) : null,
      meta: meta ? { dados: meta, progresso: progressoDaMeta(meta, atual, hoje) } : null,
      metaRestrita,
    });
  }

  private async documento(
    alunoId: string,
    alunoNome: string,
    leitor: Leitor,
    passos: string[],
    objetivoDoAluno: string | null,
  ): Promise<DocumentoDoAcompanhamento> {
    const quem = leitor.usuarioId;
    const hoje = this.hoje();
    const [academia, desempenho, ficha, meta, resumos, vigente, contratos] = await Promise.all([
      this.identidade.atual(),
      this.treinos.desempenho(alunoId),
      this.treinos.fichaAtivaDoAluno(alunoId),
      this.metas.doAluno(alunoId),
      this.alunos.resumos([alunoId]),
      this.contratos.vigenteDoAluno(alunoId),
      this.contratos.doAluno(alunoId),
    ]);
    const avaliacoes: AvaliacoesLidas = leitor.veSaude
      ? await this.saude.avaliacoes(alunoId, quem)
      : { situacao: 'restrita' };
    const oculta = restrita(meta, leitor);
    const professorNome = await this.professor(resumos.get(alunoId)?.professorId ?? null, quem);
    const desde = contratos.map((contrato) => contrato.inicio).sort()[0];
    const plano = [
      vigente ? `Plano ${vigente.planoNome}` : null,
      desde ? `aluno desde ${mesEAno(desde)}` : null,
    ].filter(Boolean);
    const atual =
      meta && !oculta ? await this.medidaAtual(meta, alunoId, quem, desempenho, avaliacoes) : null;
    return {
      academia,
      alunoNome,
      geradoEm: dataBr(hoje),
      plano: plano.length ? plano.join(' · ') : null,
      professorNome,
      kpis: kpis(desempenho),
      cargas: tabelaDeCargas(desempenho, hoje, ficha),
      avaliacao: tabelaDaAvaliacao(avaliacoes),
      objetivoDoAluno,
      objetivoDaFicha: ficha?.objetivo ?? null,
      meta: meta && !oculta ? metaNoDocumento(meta, progressoDaMeta(meta, atual, hoje)) : null,
      metaRestrita: oculta,
      passos,
    };
  }

  /** O professor do aluno; sem ele, quem gera, se for professor. */
  private async professor(professorId: string | null, usuarioId: string): Promise<string | null> {
    if (professorId) {
      const professor = await this.funcionarios.porId(professorId);
      if (professor) {
        return professor.nome;
      }
    }
    const equipe = await this.funcionarios.ativosPorCargo(['professor']);
    return equipe.find((funcionario) => funcionario.usuarioId === usuarioId)?.nome ?? null;
  }
}

/** Média de dias com treino nas últimas 4 semanas fechadas (a em curso fica de fora). */
function mediaSemanal(desempenho: Desempenho): number {
  const fechadas = desempenho.semanas.slice(0, -1).slice(-SEMANAS_DA_VARIACAO);
  if (fechadas.length === 0) {
    return 0;
  }
  const soma = fechadas.reduce((total, semana) => total + semana.treinos, 0);
  return Math.round((soma / fechadas.length) * 10) / 10;
}

function medidaDaAvaliacao(medidas: MedidasDaAvaliacao, tipo: TipoDeMeta): number | null {
  if (tipo === 'peso') {
    return medidas.pesoDecimos;
  }
  if (tipo === 'gordura') {
    return medidas.gorduraDecimos;
  }
  return tipo === 'massa_magra' ? medidas.massaMagraDecimos : null;
}

const tomDe = (valor: number | null): Tom =>
  valor === null || valor === 0 ? null : valor > 0 ? 'bom' : 'ruim';

function kpis(desempenho: Desempenho): DocumentoDoAcompanhamento['kpis'] {
  const recentes = desempenho.semanas.slice(-SEMANAS_DA_VARIACAO);
  const anteriores = desempenho.semanas.slice(0, -SEMANAS_DA_VARIACAO);
  const soma = (semanas: typeof recentes) => semanas.reduce((t, s) => t + s.volumeKg, 0);
  const antes = soma(anteriores);
  const variacao =
    antes > 0 && soma(recentes) > 0 ? ((soma(recentes) - antes) / antes) * 100 : null;
  const { mes } = desempenho;
  return [
    { valor: String(desempenho.indice.atual), rotulo: 'Índice de desempenho', tom: null },
    {
      valor: mes.meta ? `${mes.feitos} / ${mes.meta}` : String(mes.feitos),
      rotulo: 'Treinos no mês',
      tom: null,
    },
    {
      valor: `${desempenho.sequenciaDeSemanas} sem.`,
      rotulo: 'Sequência de semanas',
      tom: null,
    },
    {
      valor: variacao === null ? '—' : `${comSinal(variacao, 0)}%`,
      rotulo: 'Volume vs 4 sem. antes',
      tom: tomDe(variacao === null ? null : Math.round(variacao)),
    },
  ];
}

/** As cargas mais registradas nas 8 semanas, com a de hoje e a variação de 4 semanas. */
function tabelaDeCargas(
  desempenho: Desempenho,
  hoje: DataCivil,
  ficha: { treinos: readonly { exercicios: readonly { nome: string }[] }[] } | null,
): TabelaDoDocumento {
  const ordem = ficha?.treinos.flatMap((treino) => treino.exercicios.map((e) => e.nome)) ?? [];
  const posicao = (nome: string) => {
    const i = ordem.indexOf(nome);
    return i === -1 ? ordem.length : i;
  };
  const limite = somarDias(hoje, -7 * SEMANAS_DA_VARIACAO);
  const linhas: LinhaDaTabela[] = [...desempenho.evolucoes]
    .sort(
      (a, b) => b.pontos.length - a.pontos.length || posicao(a.exercicio) - posicao(b.exercicio),
    )
    .slice(0, CARGAS_NA_TABELA)
    .flatMap((evolucao) => {
      const ultimo = evolucao.pontos.at(-1);
      const referencia =
        evolucao.pontos.filter((ponto) => ponto.dia <= limite).at(-1) ?? evolucao.pontos[0];
      if (!ultimo || !referencia) {
        return [];
      }
      const diferenca = Math.round((ultimo.cargaKg - referencia.cargaKg) * 10) / 10;
      return [
        {
          rotulo: evolucao.exercicio,
          valor: ultimo.rotulo,
          variacao: diferenca === 0 ? '=' : `${comSinal(diferenca)} kg`,
          tom: tomDe(diferenca),
        },
      ];
    });
  return {
    colunas: ['Cargas principais', 'Hoje', '4 sem.'],
    linhas,
    aviso: linhas.length ? null : 'Sem cargas registradas nas últimas 8 semanas.',
  };
}

function tabelaDaAvaliacao(avaliacoes: AvaliacoesLidas): TabelaDoDocumento {
  const vazia = (aviso: string): TabelaDoDocumento => ({
    colunas: ['Avaliação física', '', ''],
    linhas: [],
    aviso,
  });
  switch (avaliacoes.situacao) {
    case 'restrita':
      return { colunas: ['Avaliação física: acesso restrito', '', ''], linhas: [], aviso: null };
    case 'desligada':
      return vazia('As avaliações físicas não estão ativas nesta academia.');
    case 'sem_consentimento':
      return vazia('Não exibida: o aluno não autorizou o uso de dados de saúde.');
    case 'nenhuma':
      return vazia('Nenhuma avaliação física registrada.');
    case 'lida':
      break;
  }
  const { atual, anterior } = avaliacoes;
  const linha = (
    rotulo: string,
    valor: number | null,
    antes: number | null | undefined,
    sufixo: string,
    unidadeDaVariacao: string,
  ): LinhaDaTabela[] => {
    if (valor === null) {
      return [];
    }
    const diferenca = antes === null || antes === undefined ? null : (valor - antes) / 10;
    return [
      {
        rotulo,
        valor: `${numero(valor / 10)}${sufixo}`,
        variacao: diferenca === null ? '—' : `${comSinal(diferenca)}${unidadeDaVariacao}`,
        tom: null,
      },
    ];
  };
  return {
    colunas: [`Avaliação ${diaEMes(atual.data)}`, 'Valor', 'Variação'],
    linhas: [
      ...linha('Peso', atual.pesoDecimos, anterior?.pesoDecimos, ' kg', ' kg'),
      ...linha('Gordura', atual.gorduraDecimos, anterior?.gorduraDecimos, '%', ' p.p.'),
      ...linha('Massa magra', atual.massaMagraDecimos, anterior?.massaMagraDecimos, ' kg', ' kg'),
    ],
    aviso: null,
  };
}

function metaNoDocumento(
  meta: MetaDoAluno,
  progresso: ProgressoDaMeta,
): NonNullable<DocumentoDoAcompanhamento['meta']> {
  const ritmos: string[] = [];
  if (meta.tipo === 'frequencia') {
    if (progresso.atual) {
      ritmos.push(
        `Média das últimas 4 semanas: ${numero(progresso.atual.valor)} por semana · meta: ${numero(meta.valorAlvo)}`,
      );
    }
  } else {
    if (progresso.ritmoAtual !== null) {
      ritmos.push(`Ritmo atual: ${ritmoPorMes(meta.tipo, progresso.ritmoAtual)}`);
    }
    if (progresso.ritmoNecessario !== null) {
      ritmos.push(`necessário: ${ritmoPorMes(meta.tipo, progresso.ritmoNecessario)}`);
    }
  }
  const tom: Tom =
    progresso.situacao === 'alcancada' || progresso.situacao === 'dentro_do_prazo'
      ? 'bom'
      : progresso.situacao === 'atencao' || progresso.situacao === 'prazo_vencido'
        ? 'ruim'
        : null;
  return {
    frase: fraseDaMeta(meta),
    inicio: `${valorDaMeta(meta.tipo, meta.valorInicial)} em ${dataBr(meta.inicio)}`,
    alvo: valorDaMeta(meta.tipo, meta.valorAlvo),
    hoje: progresso.atual ? `Hoje ${valorDaMeta(meta.tipo, progresso.atual.valor)}` : null,
    fracao: progresso.fracao,
    ritmo: ritmos.join(' · '),
    situacao: TEXTO_DA_SITUACAO[progresso.situacao],
    tom,
  };
}

function slug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

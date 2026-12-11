import type { INestApplicationContext } from '@nestjs/common';
import { RepositorioDeAlunos } from '../modules/alunos/application/portas';
import { somarDias } from '../modules/alunos/domain/datas';
import {
  RepositorioDeAulas,
  RepositorioDeOcorrencias,
  RepositorioDeReservas,
} from '../modules/aulas/application/portas';
import {
  type CorDeAula,
  diaDaSemana,
  instanteEmSaoPaulo,
  type ModalidadeDeAula,
} from '../modules/aulas/domain/aula';
import { RepositorioDeAvisos } from '../modules/avisos/application/portas';
import type { TipoDeAviso } from '../modules/avisos/domain/aviso';
import {
  RepositorioDeFormasDePagamento,
  RepositorioDePagamentos,
  RepositorioDeParcelas,
} from '../modules/cobranca/application/portas';
import { setorDaOrigem } from '../modules/cobranca/domain/pagamento';
import {
  RepositorioDeCategorias,
  RepositorioDeConfiguracaoDaLoja,
  RepositorioDeMovimentos,
  RepositorioDeProdutos,
} from '../modules/loja/application/portas';
import {
  CORES_SUGERIDAS_DE_CATEGORIA,
  type NomeDeCorDeCategoria,
} from '../modules/loja/domain/catalogo';
import { CONFIGURACAO_PADRAO_DA_LOJA } from '../modules/loja/domain/configuracao';
import type { DataCivil } from '../modules/platform/domain/relogio';
import { RepositorioDeAvaliacoes } from '../modules/saude/application/portas';
import { RepositorioDeConsultas } from '../modules/saude/application/portas-da-nutricao';
import { RepositorioDePacotes } from '../modules/saude/application/portas-do-personal';
import { CONFIGURACAO_PADRAO_DE_NUTRICAO, instanteDaAgenda } from '../modules/saude/domain/agenda';
import {
  CONFIGURACAO_PADRAO_DE_PERSONAL,
  validadeDoPacote,
} from '../modules/saude/domain/personal';
import {
  RepositorioDeCargas,
  RepositorioDeExecucoes,
  RepositorioDeFichas,
} from '../modules/treinos/application/portas';
import type { TreinoDaFicha } from '../modules/treinos/domain/ficha';
import type { ContextoDaDemo } from './demo';
import { semearMetaDoAluno } from './meta-do-acompanhamento';
import { semearBiblioteca } from './biblioteca';
import {
  diasDeTreinoAnteriores,
  hojeHa,
  noMesAnterior,
  nomeDoDia,
  proximoDia,
  segundaDe,
  semanasAtras,
} from './demo-datas';

// Conteúdo das telas do app na academia demo. Cada função roda dentro da transação do tenant demo,
// grava direto pelos repositórios (sem eventos: nada é enviado nem cobrado) e não repete o que já há.

export interface PagamentosDaDemo {
  alunoId: string;
  contratoId: string;
  hoje: DataCivil;
  diaDoMes: number;
  proximoVencimento: DataCivil;
  valorCentavos: number;
}

/** Os três meses anteriores pagos (o mais antigo no cartão) e a próxima mensalidade em aberto. */
export async function semearPagamentos(
  app: Pick<INestApplicationContext, 'get'>,
  dados: PagamentosDaDemo,
): Promise<void> {
  const parcelas = app.get(RepositorioDeParcelas);
  const pagamentos = app.get(RepositorioDePagamentos);
  const { alunoId, contratoId, valorCentavos } = dados;
  const criarParcela = (vencimento: DataCivil) =>
    parcelas.criarCronograma({ contratoId, alunoId, periodo: vencimento }, [
      { numero: 1, totalDeParcelas: 1, valorCentavos, vencimento },
    ]);

  const pagas = [3, 2, 1].map((meses) => ({
    vencimento: noMesAnterior(dados.hoje, meses, dados.diaDoMes),
    cartao: meses === 3,
  }));
  for (const { vencimento } of pagas) {
    await criarParcela(vencimento);
  }
  await criarParcela(dados.proximoVencimento);
  const gravadas = await parcelas.doContrato(contratoId);
  for (const { vencimento, cartao } of pagas) {
    const parcela = gravadas.find((item) => item.vencimento === vencimento);
    if (!parcela) {
      continue;
    }
    await pagamentos.criar({
      parcelaId: parcela.id,
      cobrancaId: null,
      contratoId,
      alunoId,
      valorCentavos,
      taxaCentavos: 0,
      forma: cartao ? 'cartao' : 'pix',
      canal: cartao ? 'provedor' : 'balcao',
      origem: 'mensalidade',
      setor: setorDaOrigem('mensalidade'),
      emDuplicidade: false,
      provedor: null,
      idEventoExterno: null,
      confirmadoEm: new Date(`${vencimento}T15:00:00Z`),
    });
    await parcelas.atualizar(parcela.id, { pagoCentavos: valorCentavos, situacao: 'paga' });
  }
  await app.get(RepositorioDeFormasDePagamento).salvar({
    alunoId,
    forma: 'cartao',
    tokenDoCartao: 'cartao-ficticio-da-demonstracao',
    finalDoCartao: '4242',
    atualizadoEm: new Date(`${noMesAnterior(dados.hoje, 3, dados.diaDoMes)}T15:00:00Z`),
  });
}

type Exercicio = readonly [
  nome: string,
  series: number,
  repeticoes: number,
  cargaKg: number | null,
  video: string,
];

const TREINOS: ReadonlyArray<{ nome: string; foco: string; exercicios: readonly Exercicio[] }> = [
  {
    nome: 'A',
    foco: 'Peito e tríceps',
    exercicios: [
      ['Supino reto', 4, 10, 40, 'rT7DgCr-3pg'],
      ['Supino inclinado', 3, 12, 30, 'rT7DgCr-3pg'],
      ['Crucifixo', 3, 12, 14, 'rT7DgCr-3pg'],
      ['Tríceps testa', 3, 12, 20, 'kwG2ipFRgfo'],
      ['Tríceps corda', 3, 15, 25, 'kwG2ipFRgfo'],
      ['Mergulho', 3, 10, null, 'rT7DgCr-3pg'],
    ],
  },
  {
    nome: 'B',
    foco: 'Costas',
    exercicios: [
      ['Puxada frontal', 4, 10, 45, 'CAwf7n6Luuc'],
      ['Remada curvada', 4, 10, 35, 'FWJR5Ve8bnQ'],
      ['Remada baixa', 3, 12, 40, 'FWJR5Ve8bnQ'],
      ['Rosca direta', 3, 12, 20, 'kwG2ipFRgfo'],
    ],
  },
  {
    nome: 'C',
    foco: 'Pernas',
    exercicios: [
      ['Agachamento livre', 4, 10, 60, 'bEv6CCg2BC8'],
      ['Leg press', 4, 12, 120, 'IZxyjW7MPJQ'],
      ['Mesa flexora', 3, 12, 35, 'IZxyjW7MPJQ'],
      ['Prancha', 3, 1, null, 'ASdvN_XEl_c'],
    ],
  },
];

const treinosDaFicha = (): TreinoDaFicha[] =>
  TREINOS.map(({ nome, foco, exercicios }) => ({
    nome,
    foco,
    exercicios: exercicios.map(([exercicio, series, repeticoes, cargaKg, video]) => ({
      exercicioId: null,
      nome: exercicio,
      series,
      repeticoes,
      cargaKg,
      descansoSegundos: 60,
      videoUrl: `https://youtu.be/${video}`,
    })),
  }));

/** Supino por semana para trás (0 é a em curso): de 32 a 40 kg, "+8 kg". */
const SUPINO_POR_SEMANA = [40, 38, 38, 37, 36, 34, 33, 32];

/** Quanto cada exercício subiu nas 8 semanas; os que não estão aqui, 2 kg. */
const GANHOS: Readonly<Record<string, number>> = {
  'Agachamento livre': 6,
  'Remada curvada': 5,
  'Leg press': 4,
};

/** A carga usada há tantas semanas; desde a semana passada é a prescrita na ficha. */
function cargaNaSemana(exercicio: string, prescrita: number, semana: number): number {
  if (exercicio === 'Supino reto') {
    return SUPINO_POR_SEMANA[Math.min(semana, 7)] ?? prescrita;
  }
  const ganho = GANHOS[exercicio] ?? 2;
  return prescrita - Math.round((ganho * Math.max(0, Math.min(semana, 7) - 1)) / 6);
}

/** Ficha A, B e C; A com 2 de 6 feitos hoje, os dias do mês e o supino subindo 8 kg. */
export async function semearTreinos(demo: ContextoDaDemo) {
  const { app, alunoId, agora, hoje, equipe } = demo;
  // A biblioteca com as alternativas (máquina ocupada) de todos os exercícios da ficha.
  await semearBiblioteca(app);
  const fichas = app.get(RepositorioDeFichas);
  if (await fichas.atualDoAluno(alunoId, 'sistema:seed')) {
    return;
  }
  const aprovadaEm = new Date(agora.getTime() - 30 * 86_400_000);
  const ficha = await fichas.criar({
    alunoId,
    professorId: equipe.get('Diego Martins') ?? null,
    nome: 'Hipertrofia A/B/C',
    objetivo: 'Hipertrofia',
    nivel: 'intermediario',
    frequenciaSemanal: 4,
    divisao: 'ABC',
    validaAte: somarDias(hoje, 60),
    restricoes: null,
    situacao: 'ativa',
    origem: 'manual',
    treinos: treinosDaFicha(),
    aprovadaPorId: null,
    aprovadaEm,
    atualizadaEm: aprovadaEm,
  });
  const execucoes = app.get(RepositorioDeExecucoes);
  const registrar = (
    exercicio: string,
    cargaKg: number | null,
    treino: string,
    realizadoEm: Date,
    esforco: number | null = 7,
  ) =>
    execucoes.registrar({
      alunoId,
      fichaId: ficha.id,
      exercicio,
      cargaKg,
      esforco,
      chave: null,
      treino,
      realizadoEm,
    });
  const cargas = app.get(RepositorioDeCargas);
  const salvarCarga = (exercicio: string, cargaKg: number, dia: DataCivil, registradoEm: Date) =>
    cargas.salvarDoDia({ alunoId, exercicio, dia, cargaKg, pesoDoCorpo: false, registradoEm });
  const aoMeioDia = (dia: DataCivil) => instanteEmSaoPaulo(dia, '12:00');

  const anteriores = diasDeTreinoAnteriores(hoje);
  for (const [indice, dia] of anteriores.entries()) {
    const treino = TREINOS[indice % TREINOS.length];
    for (const [nome, , , prescrita] of treino?.exercicios ?? []) {
      const cargaKg =
        prescrita === null ? null : cargaNaSemana(nome, prescrita, semanasAtras(dia, hoje));
      await registrar(nome, cargaKg, treino?.nome ?? 'A', aoMeioDia(dia));
      if (cargaKg !== null) {
        await salvarCarga(nome, cargaKg, dia, aoMeioDia(dia));
      }
    }
  }
  // Um registro a mais no supino, num dia sem o treino A: é a evolução em destaque no Início.
  const extra = anteriores[1];
  if (extra) {
    await salvarCarga('Supino reto', 32, extra, aoMeioDia(extra));
  }
  // Sem nota de esforço: o treino de hoje está pela metade, não concluído.
  for (const [nome, cargaKg, minutosAtras] of [
    ['Supino reto', 40, 30],
    ['Supino inclinado', 30, 20],
  ] as const) {
    const feitoEm = hojeHa(hoje, agora, minutosAtras);
    await registrar(nome, cargaKg, 'A', feitoEm, null);
    await salvarCarga(nome, cargaKg, hoje, feitoEm);
  }
}

interface AulaDaDemo {
  nome: string;
  modalidade: ModalidadeDeAula;
  professor: string;
  horario: string;
  vagas: number;
  cor: CorDeAula;
  descricao: string | null;
}

// As vagas são as livres da tela mais os três colegas fictícios; no Jiu-Jitsu, lotado, há fila.
// As quatro primeiras são as da tela: são a grade de hoje.
const AULAS: readonly AulaDaDemo[] = [
  aula('CrossFit', 'coletiva', 'Diego Martins', '06:30', 5, 'laranja', 'Turma da manhã'),
  aula('Spinning', 'coletiva', 'Lia Fernandes', '18:30', 14, 'azul', null),
  aula('Zumba', 'coletiva', 'Camila Rocha', '19:30', 6, 'roxo', null),
  aula('Jiu-Jitsu', 'luta', 'Diego Martins', '20:30', 3, 'amarelo', 'Exame de faixa'),
  aula('Pilates', 'coletiva', 'Lia Fernandes', '07:30', 14, 'verde', null),
  aula('Yoga', 'coletiva', 'Camila Rocha', '08:00', 15, 'azul', null),
  aula('Funcional', 'coletiva', 'Camila Rocha', '12:00', 20, 'verde', 'Treino no almoço'),
  aula('Muay thai', 'luta', 'Diego Martins', '19:00', 18, 'vermelho', null),
  aula('Boxe', 'luta', 'Diego Martins', '20:00', 16, 'vermelho', null),
  aula('Cross training', 'coletiva', 'Diego Martins', '09:00', 20, 'laranja', 'Aulão de sábado'),
  aula('Ritmos', 'coletiva', 'Lia Fernandes', '10:00', 24, 'roxo', null),
];

function aula(
  nome: string,
  modalidade: ModalidadeDeAula,
  professor: string,
  horario: string,
  vagas: number,
  cor: CorDeAula,
  descricao: string | null,
): AulaDaDemo {
  return { nome, modalidade, professor, horario, vagas, cor, descricao };
}

const SEGUNDA_A_SABADO = [1, 2, 3, 4, 5, 6];
const AULAS_DE_HOJE = ['CrossFit', 'Spinning', 'Zumba', 'Jiu-Jitsu'];
const COM_RESERVA = ['Spinning', 'Jiu-Jitsu'];

/** A semana comum, de segunda (1) a sábado (6). */
const GRADE_DA_SEMANA: Readonly<Record<number, readonly string[]>> = {
  1: ['CrossFit', 'Pilates', 'Spinning', 'Zumba'],
  2: ['Yoga', 'Funcional', 'Muay thai'],
  3: ['CrossFit', 'Spinning', 'Jiu-Jitsu'],
  4: ['Pilates', 'Funcional', 'Boxe'],
  5: ['Yoga', 'Spinning', 'Zumba', 'Muay thai'],
  6: ['Cross training', 'Ritmos'],
};

/**
 * Os dias da semana de uma aula. O dia de hoje (no domingo, a segunda) troca a grade comum pela da
 * tela; o dia da reserva do Spinning, quando é outro, ganha também o Spinning e o Jiu-Jitsu.
 */
function diasDaAulaDemo(nome: string, hoje: number, daReserva: number): number[] {
  return SEGUNDA_A_SABADO.filter((dia) => {
    if (dia === hoje) {
      return AULAS_DE_HOJE.includes(nome);
    }
    const naSemana = GRADE_DA_SEMANA[dia]?.includes(nome) ?? false;
    return naSemana || (dia === daReserva && COM_RESERVA.includes(nome));
  });
}

const COLEGAS = [
  { nome: 'Ana Ficta', cpf: '90000000175' },
  { nome: 'Davi Ficto', cpf: '90000000256' },
  { nome: 'Marta Ficta', cpf: '90000000337' },
];

/** O dia da reserva do Spinning: o próximo, de segunda a sábado, antes das 18h30. */
const diaDoSpinning = (hoje: DataCivil, agora: Date): DataCivil =>
  proximoDia(hoje, agora, '18:30', (dia) => dia !== 7);

async function colegas(app: Pick<INestApplicationContext, 'get'>): Promise<string[]> {
  const alunos = app.get(RepositorioDeAlunos);
  const unidadeId = await alunos.unidadePadrao();
  const ids: string[] = [];
  for (const { nome, cpf } of COLEGAS) {
    const id =
      (await alunos.idPorCpf(cpf)) ??
      (
        await alunos.criar({
          nome,
          cpf,
          telefone: null,
          email: null,
          dataNascimento: null,
          professorId: null,
          objetivos: null,
          restricoes: null,
          leadId: null,
          unidadeId,
        })
      ).id;
    ids.push(id);
  }
  return ids;
}

/** Grade da semana com vagas, a reserva do Spinning (bike 12) e a fila do Jiu-Jitsu. */
export async function semearAulas({ app, alunoId, agora, hoje, equipe }: ContextoDaDemo) {
  const aulas = app.get(RepositorioDeAulas);
  if ((await aulas.todas()).length > 0) {
    return;
  }
  const ocorrencias = app.get(RepositorioDeOcorrencias);
  const reservas = app.get(RepositorioDeReservas);
  const outros = await colegas(app);
  const doSpinning = diaDoSpinning(hoje, agora);
  const diaDeHoje = diaDaSemana(hoje) === 7 ? 1 : diaDaSemana(hoje);
  const entrou = (diasAtras: number, ordem: number) =>
    new Date(agora.getTime() - diasAtras * 86_400_000 + ordem * 1000);

  for (const dados of AULAS) {
    const dias = diasDaAulaDemo(dados.nome, diaDeHoje, diaDaSemana(doSpinning));
    if (dias.length === 0) {
      continue;
    }
    const criada = await aulas.criar({
      nome: dados.nome,
      modalidade: dados.modalidade,
      professorId: equipe.get(dados.professor) ?? null,
      dias,
      horario: dados.horario,
      duracaoMinutos: 50,
      vagas: dados.vagas,
      exigirReserva: true,
      listaDeEspera: true,
      notificar: false,
      notificarMinutosAntes: 15,
      cor: dados.cor,
      descricao: dados.descricao,
      criadoEm: entrou(30, 0),
    });
    // A semana que vem pela frente (o dia da reserva está sempre nela).
    for (let adiante = 0; adiante <= 7; adiante += 1) {
      const data = somarDias(hoje, adiante);
      if (!dias.includes(diaDaSemana(data))) {
        continue;
      }
      const inicio = instanteEmSaoPaulo(data, dados.horario);
      const ocorrencia = await ocorrencias.travar({ aulaId: criada.id, data, inicio });
      for (const [ordem, colegaId] of outros.entries()) {
        await reservas.criar({
          ocorrenciaId: ocorrencia.id,
          alunoId: colegaId,
          situacao: 'reservada',
          origem: 'app',
          entrouEm: entrou(2, ordem),
        });
      }
      if (data === doSpinning && (dados.nome === 'Spinning' || dados.nome === 'Jiu-Jitsu')) {
        const naBike = dados.nome === 'Spinning';
        await reservas.criar({
          ocorrenciaId: ocorrencia.id,
          alunoId,
          situacao: naBike ? 'reservada' : 'na_fila',
          origem: 'app',
          entrouEm: entrou(1, 0),
          posto: naBike ? 'Bike 12' : null,
        });
      }
    }
  }
}

const CATEGORIAS: ReadonlyArray<{ nome: string; cor: NomeDeCorDeCategoria }> = [
  { nome: 'Suplementos', cor: 'verde' },
  { nome: 'Roupas', cor: 'laranja' },
  { nome: 'Acessórios', cor: 'roxo' },
  // Sem produto: não vira chip no app.
  { nome: 'Bebidas', cor: 'amarelo' },
];

// As vendas passadas dão a ordem da vitrine ("mais vendidos"): a mesma da tela.
const PRODUTOS = [
  {
    nome: 'Whey protein 900 g',
    categoria: 'Suplementos',
    sku: 'WH-900',
    preco: 12900,
    vendidos: 12,
  },
  { nome: 'Creatina 300 g', categoria: 'Suplementos', sku: 'CR-300', preco: 8900, vendidos: 8 },
  { nome: 'Camiseta dry', categoria: 'Roupas', sku: 'CM-DRY', preco: 5900, vendidos: 5 },
  { nome: 'Coqueteleira', categoria: 'Acessórios', sku: 'CQ-600', preco: 2500, vendidos: 3 },
];

const ESTOQUE_INICIAL = 40;

/** Os quatro produtos e as quatro categorias da Loja, sem o cupom (os preços são os da tela). */
export async function semearLoja({ app, agora }: ContextoDaDemo) {
  const categorias = app.get(RepositorioDeCategorias);
  if ((await categorias.listar()).length > 0) {
    return;
  }
  await app
    .get(RepositorioDeConfiguracaoDaLoja)
    .salvar({ ...CONFIGURACAO_PADRAO_DA_LOJA, cupomPrimeiraCompra: false });
  const idDaCategoria = new Map<string, string>();
  for (const [indice, categoria] of CATEGORIAS.entries()) {
    const criada = await categorias.criar({
      ...categoria,
      cor: CORES_SUGERIDAS_DE_CATEGORIA[categoria.cor],
      posicao: indice + 1,
      ativa: true,
    });
    idDaCategoria.set(categoria.nome, criada.id);
  }
  const produtos = app.get(RepositorioDeProdutos);
  const movimentos = app.get(RepositorioDeMovimentos);
  const cadastro = agora.getTime() - 30 * 86_400_000;
  for (const [indice, dados] of PRODUTOS.entries()) {
    const estoque = ESTOQUE_INICIAL - dados.vendidos;
    const criadoEm = new Date(cadastro + indice * 1000);
    const { id } = await produtos.criar({
      nome: dados.nome,
      categoriaId: idDaCategoria.get(dados.categoria) as string,
      sku: dados.sku,
      precoCentavos: dados.preco,
      custoCentavos: Math.round(dados.preco * 0.6),
      estoque,
      estoqueMinimo: 5,
      descricao: '',
      fotoChave: null,
      apareceNoApp: true,
      avisarEstoqueBaixo: false,
      ativo: true,
      criadoEm,
    });
    const movimento = { produtoId: id, pedidoId: null, usuarioId: null, ocorridoEm: criadoEm };
    await movimentos.registrar({
      ...movimento,
      tipo: 'entrada_inicial',
      quantidade: ESTOQUE_INICIAL,
      estoqueDepois: ESTOQUE_INICIAL,
    });
    await movimentos.registrar({
      ...movimento,
      tipo: 'venda',
      quantidade: -dados.vendidos,
      estoqueDepois: estoque,
    });
  }
}

/** O dia da semana mais recente entre 2 e 6 dias atrás; sem ele, `padrao` dias atrás. */
function diasAtrasDo(hoje: DataCivil, diaDaSemanaProcurado: number, padrao: number): number {
  for (let atras = 2; atras <= 6; atras += 1) {
    if (diaDaSemana(somarDias(hoje, -atras)) === diaDaSemanaProcurado) {
      return atras;
    }
  }
  return padrao;
}

/** Cinco avisos, os dois mais novos por ler. */
export async function semearAvisos({ app, alunoId, agora, hoje }: ContextoDaDemo) {
  const avisos = app.get(RepositorioDeAvisos);
  const destinatario = { tipo: 'aluno', id: alunoId } as const;
  if ((await avisos.doDestinatario(destinatario)).length > 0) {
    return;
  }
  const vencimento = somarDias(hoje, 14);
  const mes = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' })
    .format(new Date(`${vencimento}T12:00:00Z`))
    .slice(0, 3);
  const ontem = somarDias(hoje, -1);
  const daFicha = diasAtrasDo(hoje, 1, 3);
  const daPiscina = Math.max(Math.min(6, daFicha + 2), diasAtrasDo(hoje, 6, 5));
  const spinning = nomeDoDia(diaDoSpinning(hoje, agora));
  const aviso = (
    tipo: TipoDeAviso,
    titulo: string,
    texto: string,
    link: string | null,
    criadoEm: Date,
    lido: boolean,
  ) => ({ destinatario, tipo, titulo, texto, link, criadoEm, lidoEm: lido ? criadoEm : null });

  await avisos.criar([
    aviso(
      'plano',
      `Plano vence em ${vencimento.slice(8)}/${mes}`,
      'Renove com 1 toque e mantenha seus acessos.',
      '/plano',
      hojeHa(hoje, agora, 60),
      false,
    ),
    aviso(
      'aula',
      'Zumba aos sábados, 9h',
      'Nova turma com a Profa. Camila. Reserve pelo app.',
      '/aulas',
      instanteEmSaoPaulo(ontem, '18:00'),
      false,
    ),
    aviso(
      'reserva',
      'Reserva confirmada',
      `Spinning, ${spinning} 18h30, bike 12.`,
      '/aulas',
      instanteEmSaoPaulo(ontem, '10:30'),
      true,
    ),
    aviso(
      'ficha',
      'Ficha atualizada',
      'Seu professor ajustou o treino A.',
      '/treino',
      instanteEmSaoPaulo(somarDias(hoje, -daFicha), '08:00'),
      true,
    ),
    aviso(
      'comunicado',
      'Manutenção da piscina',
      'Fechada no domingo, das 8h às 12h.',
      null,
      instanteEmSaoPaulo(somarDias(hoje, -daPiscina), '12:00'),
      true,
    ),
  ]);
}

/**
 * Consulta na próxima quinta, 15h; duas bioimpedâncias; pacote de personal com 2 sessões; a meta do
 * acompanhamento (gordura de 22,1% para 20% em 6 meses: "dentro do prazo" com a última bioimpedância).
 */
export async function semearSaude({ app, alunoId, agora, hoje, equipe }: ContextoDaDemo) {
  const nutricionista = equipe.get('Renata Alves');
  const professor = equipe.get('Diego Martins');
  if (!nutricionista || !professor) {
    throw new Error('Seed da demo: a equipe fictícia está incompleta.');
  }

  const avaliacoes = app.get(RepositorioDeAvaliacoes);
  if ((await avaliacoes.resumosDoAluno(alunoId)).length === 0) {
    const medidas = [
      { diasAtras: 97, pesoDecimos: 836, gorduraDecimos: 221, massaMagraDecimos: 615 },
      { diasAtras: 7, pesoDecimos: 824, gorduraDecimos: 213, massaMagraDecimos: 621 },
    ];
    for (const { diasAtras, ...valores } of medidas) {
      const data = somarDias(hoje, -diasAtras);
      await avaliacoes.criar({
        ...valores,
        alturaCm: 178,
        cinturaDecimos: null,
        quadrilDecimos: null,
        bracoDecimos: null,
        restricoes: null,
        tipo: 'Bioimpedância',
        alunoId,
        avaliadorId: nutricionista,
        data,
        mostrarNoApp: true,
        registradaPorId: null,
        criadaEm: new Date(`${data}T13:00:00Z`),
      });
    }
  }

  await semearMetaDoAluno(
    app,
    alunoId,
    professor,
    {
      tipo: 'gordura',
      exercicio: null,
      valorInicial: 22.1,
      valorAlvo: 20,
      inicio: somarDias(hoje, -97),
      prazo: somarDias(hoje, 180),
    },
    agora,
  );

  const consultas = app.get(RepositorioDeConsultas);
  if ((await consultas.doAluno(alunoId)).length === 0) {
    const inicio = instanteDaAgenda(
      proximoDia(hoje, agora, '15:00', (dia) => dia === 4),
      '15:00',
    );
    await consultas.criar({
      alunoId,
      profissionalId: nutricionista,
      tipo: 'retorno',
      situacao: 'confirmada',
      inicio,
      fim: new Date(inicio.getTime() + CONFIGURACAO_PADRAO_DE_NUTRICAO.duracaoMinutos * 60_000),
      origem: 'painel',
      sala: 'sala 2',
      criadaEm: agora,
    });
  }

  const pacotes = app.get(RepositorioDePacotes);
  if ((await pacotes.doAluno(alunoId)).length === 0) {
    // Sem pagamento ligado: a lista de pagamentos do app mostra só as três mensalidades.
    const compradoEm = segundaDe(somarDias(hoje, -28));
    await pacotes.criar({
      alunoId,
      professorId: professor,
      sessoes: 8,
      restantes: 2,
      valorCentavos: 64000,
      compradoEm,
      venceEm: validadeDoPacote(compradoEm, CONFIGURACAO_PADRAO_DE_PERSONAL.validadeDias),
      situacao: 'ativo',
      cobrancaId: null,
      criadoEm: new Date(`${compradoEm}T13:00:00Z`),
    });
  }
}

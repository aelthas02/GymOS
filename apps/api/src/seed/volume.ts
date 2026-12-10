import type { INestApplicationContext } from '@nestjs/common';
import type { MotivoDeNegacao, ResultadoDeAcesso } from '@gymos/shared-acesso';
import type { Env } from '../config/env';
import { ENV } from '../config/env.module';
import type { NovoAcesso } from '../modules/acesso/application/portas';
import { AlertasDeFrequencia } from '../modules/acesso/application/alertas';
import { RepositorioDeAcessos } from '../modules/acesso/application/portas';
import {
  type PlanoComAlunos,
  RepositorioDeAlunos,
  RepositorioDeContratos,
  RepositorioDePlanos,
} from '../modules/alunos/application/portas';
import { diasEntre as distancia, somarDias } from '../modules/alunos/domain/datas';
import { avaliarContrato, CONFIGURACAO_PADRAO } from '../modules/alunos/domain/contrato';
import {
  RepositorioDeAulas,
  RepositorioDeOcorrencias,
  RepositorioDeReservas,
} from '../modules/aulas/application/portas';
import { type Aula, diaDaSemana, instanteEmSaoPaulo } from '../modules/aulas/domain/aula';
import {
  RepositorioDePagamentos,
  RepositorioDeParcelas,
} from '../modules/cobranca/application/portas';
import {
  type Canal,
  type FormaDoPagamento,
  type Origem,
  setorDaOrigem,
} from '../modules/cobranca/domain/pagamento';
import type { NovaParcela } from '../modules/cobranca/domain/parcela';
import { RepositorioDeLancamentos } from '../modules/financeiro/application/portas';
import {
  RepositorioDaConfiguracaoFiscal,
  RepositorioDeNotas,
} from '../modules/fiscal/application/portas';
import {
  competenciaDe,
  descricaoDaNota,
  idDaNotaDoPagamento,
  tipoDaOrigem,
  totaisDaNota,
} from '../modules/fiscal/domain/nota-fiscal';
import type { Funcionario } from '../modules/funcionarios/application/portas';
import { RepositorioDeFuncionarios } from '../modules/funcionarios/application/portas';
import { RepositorioDeLeads } from '../modules/leads/application/portas';
import type { OrigemDoLead } from '../modules/leads/domain/lead';
import {
  RepositorioDeConfiguracaoDaLoja,
  RepositorioDePedidos,
  RepositorioDeProdutos,
} from '../modules/loja/application/portas';
import type { Produto } from '../modules/loja/domain/catalogo';
import { prazoDeRetirada } from '../modules/loja/domain/pedido';
import { Artes } from '../modules/marketing/application/artes';
import {
  RepositorioDeContatosDoMarketing,
  RepositorioDePublicacoes,
} from '../modules/marketing/application/portas';
import {
  type CanalDePublicacao,
  FORMATOS_DO_CANAL,
  type ModeloDeArte,
} from '../modules/marketing/domain/publicacao';
import { RepositorioDeTenants } from '../modules/platform/application/portas';
import { Consentimentos } from '../modules/platform/application/protecao-de-dados';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../modules/platform/domain/relogio';
import { ContextoDoTenant } from '../modules/platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../modules/platform/infra/contexto/executor-de-tenant';
import { RepositorioDeAvaliacoes } from '../modules/saude/application/portas';
import { RepositorioDeConsultas } from '../modules/saude/application/portas-da-nutricao';
import {
  RepositorioDePacotes,
  RepositorioDeSessoes,
} from '../modules/saude/application/portas-do-personal';
import { instanteDaAgenda } from '../modules/saude/domain/agenda';
import {
  CONFIGURACAO_PADRAO_DE_PERSONAL,
  validadeDoPacote,
} from '../modules/saude/domain/personal';
import { ACADEMIA_DEMO } from './demo';
import { ACADEMIA_FORJA } from './forja';
import { CONFIGURACAO_DO_SEED as MARKETING_DO_SEED } from './marketing';
import type { ModuloDeSeed } from './modulo-de-seed';
import {
  cpfDoVolume,
  diasEntre,
  emSaoPaulo,
  escolher,
  hora,
  idDeterministico,
  inteiro,
  mesmoDiaEmOutroMes,
  nomeDoMes,
  nomeDoVolume,
  pelosPesos,
  sorteio,
  telefoneDoVolume,
} from './volume-dados';

// Seed de volume (E7): dezenas de alunos fictícios com 3 meses de histórico, relativos ao Relogio,
// para nenhuma visão do painel abrir vazia (Relatórios, Financeiro, CRM, Acesso, Aulas, Loja, Saúde,
// Personal, Marketing e Notas). Grava pelos repositórios, sem eventos (nada é enviado nem cobrado).
// Idempotente: cada aluno nasce numa transação própria com tudo o que é dele, e um CPF que já existe
// pula o aluno inteiro; aulas, leads, publicações e lançamentos conferem o que já há.

type App = Pick<INestApplicationContext, 'get'>;
type NaAcademia = <T>(corpo: () => Promise<T>) => Promise<T>;

/** O que cada academia recebe. */
export interface OpcoesDoVolume {
  /** 1 a 9: entra no CPF, no telefone e na semente do sorteio (cada academia tem os seus). */
  codigo: number;
  quantidade: number;
  /** Aluguel do mês; contas e manutenção são proporcionais. */
  aluguelCentavos: number;
  /** Reservas nas aulas dos próximos dias (fora da demo e da Forja, que têm vagas de tela). */
  aulasNoFuturo: boolean;
  loja: boolean;
  saude: boolean;
  nutricao: boolean;
  personal: boolean;
  marketing: boolean;
  /** Pontos-base de comissão por nome do funcionário (só grava se ainda estiver em 0). */
  comissoes: Readonly<Record<string, number>>;
}

export const VOLUME_DA_RITMO: OpcoesDoVolume = {
  codigo: 1,
  quantidade: 60,
  aluguelCentavos: 160_000,
  aulasNoFuturo: true,
  loja: true,
  saude: true,
  nutricao: true,
  personal: true,
  marketing: true,
  comissoes: {
    'Diego Martins': 1000,
    'Lia Fernandes': 1200,
    'Camila Rocha': 1000,
    'Renata Alves': 1500,
  },
};

const VOLUME_DA_FORJA: OpcoesDoVolume = {
  codigo: 2,
  quantidade: 18,
  aluguelCentavos: 90_000,
  aulasNoFuturo: false,
  loja: false,
  saude: false,
  nutricao: false,
  personal: false,
  marketing: false,
  comissoes: { 'Bruno Teixeira': 1000 },
};

// Na demo, só o que não mexe nas telas do app do Pedro: nas aulas, só presenças passadas (as vagas
// da semana ficam as da tela); sem loja (mais vendidos), nutrição e personal (horários livres).
const VOLUME_DA_DEMO: OpcoesDoVolume = {
  codigo: 3,
  quantidade: 20,
  aluguelCentavos: 120_000,
  aulasNoFuturo: false,
  loja: false,
  saude: true,
  nutricao: false,
  personal: false,
  marketing: false,
  comissoes: {},
};

type Situacao = 'ativo' | 'atraso' | 'encerrado_por_atraso' | 'cancelado';
type FormaPreferida = 'pix' | 'pix_app' | 'cartao' | 'boleto' | 'dinheiro' | 'debito';
type Turno = readonly [inicioEmMinutos: number, fimEmMinutos: number];

const TURNOS: readonly Turno[] = [
  [6 * 60, 8 * 60 + 30],
  [11 * 60 + 30, 13 * 60 + 30],
  [17 * 60 + 30, 20 * 60 + 30],
];

/** Tudo o que se sorteia de um aluno, antes de gravar. */
interface Perfil {
  indice: number;
  nome: string;
  cpf: string;
  telefone: string;
  nascimento: DataCivil;
  marketing: boolean;
  plano: PlanoComAlunos;
  professorId: string | null;
  inicio: DataCivil;
  situacao: Situacao;
  /** Atraso (dias) de quem está em atraso. */
  atraso: number;
  /** Dia do fim sem renovação, dos cancelados. */
  encerradoEm: DataCivil | null;
  forma: FormaPreferida;
  vezesPorSemana: number;
  turno: Turno;
  /** Há quantos dias foi o último treino (0: hoje). */
  ultimoTreino: number;
}

const ehDeAulas = (plano: PlanoComAlunos): boolean =>
  plano.modalidades.some((m) => ['Aulas', 'Spinning', 'Funcional', 'Aulas coletivas'].includes(m));
const ehDeLutas = (plano: PlanoComAlunos): boolean => plano.modalidades.includes('Lutas');

/** O início do ciclo `k` do contrato (o 0 é a adesão). */
const limiteDoCiclo = (perfil: Perfil, k: number): DataCivil =>
  mesmoDiaEmOutroMes(perfil.inicio, k * perfil.plano.duracaoMeses);

function perfilDoAluno(
  opcoes: OpcoesDoVolume,
  indice: number,
  hoje: DataCivil,
  planos: readonly PlanoComAlunos[],
  professores: readonly Funcionario[],
): Perfil {
  const aleatorio = sorteio(`${opcoes.codigo}:${indice}`);
  const novo = indice % 10 < 3;
  let inicio = somarDias(hoje, -(novo ? inteiro(aleatorio, 3, 88) : inteiro(aleatorio, 95, 520)));
  if (Number(inicio.slice(8)) > 28) {
    inicio = `${inicio.slice(0, 8)}28` as DataCivil;
  }
  const pesos = planos.map((plano) => {
    const peso: Readonly<Record<string, number>> = {
      Mensal: 36,
      Trimestral: 20,
      Semestral: 20,
      Anual: 16,
    };
    return [plano, peso[plano.nome.split(' ')[0] ?? ''] ?? 10] as const;
  });
  const plano = pelosPesos(aleatorio, pesos);
  const sorteioDaSituacao = aleatorio();
  let situacao: Situacao =
    sorteioDaSituacao < 0.09
      ? 'cancelado'
      : sorteioDaSituacao < 0.16
        ? 'atraso'
        : sorteioDaSituacao < 0.2
          ? 'encerrado_por_atraso'
          : 'ativo';
  let atraso = 0;
  let encerradoEm: DataCivil | null = null;
  if (situacao === 'atraso' || situacao === 'encerrado_por_atraso') {
    atraso = situacao === 'atraso' ? inteiro(aleatorio, 1, 6) : inteiro(aleatorio, 9, 24);
    // O vencimento em atraso é o dia do mês da adesão: a adesão vem daquele dia.
    let vencido = somarDias(hoje, -atraso);
    if (Number(vencido.slice(8)) > 28) {
      atraso += Number(vencido.slice(8)) - 28;
      vencido = somarDias(hoje, -atraso);
    }
    const meses = Math.max(1, Math.round(distancia(inicio, hoje) / 30));
    inicio = mesmoDiaEmOutroMes(vencido, -meses);
  }
  const perfil: Perfil = {
    indice,
    nome: nomeDoVolume(opcoes.codigo, indice),
    cpf: cpfDoVolume(opcoes.codigo, indice),
    telefone: telefoneDoVolume(opcoes.codigo, indice),
    // Uns 4 aniversariantes no mês de hoje.
    nascimento: (indice % 12 === 5
      ? `${inteiro(aleatorio, 1978, 2005)}-${hoje.slice(5, 7)}-${String(inteiro(aleatorio, 1, 28)).padStart(2, '0')}`
      : `${inteiro(aleatorio, 1972, 2007)}-${String(inteiro(aleatorio, 1, 12)).padStart(2, '0')}-${String(inteiro(aleatorio, 1, 28)).padStart(2, '0')}`) as DataCivil,
    marketing: aleatorio() < 0.75,
    plano,
    professorId: professores.length === 0 ? null : (escolher(aleatorio, professores).id ?? null),
    inicio,
    situacao,
    atraso,
    encerradoEm,
    forma: pelosPesos<FormaPreferida>(aleatorio, [
      ['pix', 30],
      ['pix_app', 15],
      ['cartao', 30],
      ['boleto', 8],
      ['dinheiro', 9],
      ['debito', 8],
    ]),
    vezesPorSemana: pelosPesos(aleatorio, [
      [1, 10],
      [2, 25],
      [3, 30],
      [4, 20],
      [5, 15],
    ]),
    turno: escolher(aleatorio, TURNOS),
    ultimoTreino: aleatorio() < 0.13 ? inteiro(aleatorio, 8, 26) : inteiro(aleatorio, 0, 4),
  };
  if (situacao === 'cancelado') {
    // Não renovou: o fim de um ciclo entre 3 e 85 dias atrás. Sem ciclo nessa janela, fica ativo.
    for (let k = 1; k < 40; k += 1) {
      const fim = limiteDoCiclo(perfil, k);
      if (fim > somarDias(hoje, -3)) {
        break;
      }
      if (fim >= somarDias(hoje, -85)) {
        encerradoEm = fim;
      }
    }
    situacao = encerradoEm ? 'cancelado' : 'ativo';
  }
  return { ...perfil, situacao, encerradoEm };
}

interface Cenario {
  app: App;
  opcoes: OpcoesDoVolume;
  agora: Date;
  hoje: DataCivil;
  tenantId: string;
}

interface Contexto {
  planos: PlanoComAlunos[];
  equipe: Funcionario[];
  unidadeId: string;
  produtos: Produto[];
  fiscal: { codigoDoServico: string; aliquotaIssPontosBase: number } | null;
}

const TAXA_DO_CARTAO_PB = 349;
const TAXA_DO_DEBITO_PB = 199;
const TAXA_DO_BOLETO_CENTAVOS = 349;

function formaDoPagamento(
  preferida: FormaPreferida,
  valor: number,
): { forma: FormaDoPagamento; canal: Canal; taxaCentavos: number } {
  switch (preferida) {
    case 'pix':
      return { forma: 'pix', canal: 'balcao', taxaCentavos: 0 };
    case 'pix_app':
      return { forma: 'pix', canal: 'provedor', taxaCentavos: Math.round(valor * 0.0099) };
    case 'cartao':
      return {
        forma: 'cartao',
        canal: 'provedor',
        taxaCentavos: Math.round((valor * TAXA_DO_CARTAO_PB) / 10_000),
      };
    case 'boleto':
      return { forma: 'boleto', canal: 'provedor', taxaCentavos: TAXA_DO_BOLETO_CENTAVOS };
    case 'debito':
      return {
        forma: 'cartao_debito',
        canal: 'balcao',
        taxaCentavos: Math.round((valor * TAXA_DO_DEBITO_PB) / 10_000),
      };
    case 'dinheiro':
      return { forma: 'dinheiro', canal: 'balcao', taxaCentavos: 0 };
  }
}

/** O aluno e tudo o que é dele, numa transação: cadastro, contrato, cobrança, catraca e saúde. */
async function semearAluno(cenario: Cenario, contexto: Contexto, perfil: Perfil): Promise<string> {
  const { app, hoje, opcoes, tenantId } = cenario;
  const alunos = app.get(RepositorioDeAlunos);
  const existente = await alunos.idPorCpf(perfil.cpf);
  if (existente) {
    return existente;
  }
  const aleatorio = sorteio(`${opcoes.codigo}:${perfil.indice}:historico`);
  const aluno = await alunos.criar({
    nome: perfil.nome,
    cpf: perfil.cpf,
    telefone: perfil.telefone,
    email: null,
    dataNascimento: perfil.nascimento,
    professorId: perfil.professorId,
    objetivos: escolher(aleatorio, [
      'Hipertrofia',
      'Emagrecimento',
      'Condicionamento físico',
      'Saúde e qualidade de vida',
      'Ganhar força',
      null,
    ]),
    restricoes: null,
    leadId: null,
    unidadeId: contexto.unidadeId,
  });
  const alunoId = aluno.id;
  // "Aluno desde": o repositório não recebe a data do cadastro.
  await app
    .get(ContextoDoTenant)
    .cliente()
    .aluno.update({
      where: { id: alunoId },
      data: { criadoEm: emSaoPaulo(perfil.inicio, '10:00') },
    });
  const consentimentos = app.get(Consentimentos);
  if (perfil.marketing) {
    await consentimentos.registrar({
      alunoId,
      finalidade: 'marketing',
      decisao: 'aceite',
      origem: 'seed',
    });
  }

  // --- contrato e renovações ---
  const { plano } = perfil;
  let fim = perfil.encerradoEm;
  const renovados: DataCivil[] = [];
  for (let k = 1; !fim && k < 60; k += 1) {
    const limite = limiteDoCiclo(perfil, k);
    if (limite > hoje) {
      fim = limite;
    } else {
      renovados.push(limite);
    }
  }
  for (let k = 1; perfil.encerradoEm && k < 60; k += 1) {
    const limite = limiteDoCiclo(perfil, k);
    if (limite >= perfil.encerradoEm) {
      break;
    }
    renovados.push(limite);
  }
  const vencimentos: DataCivil[] = [];
  for (let m = 0; m < 200; m += 1) {
    const vencimento = mesmoDiaEmOutroMes(perfil.inicio, m);
    if (perfil.encerradoEm && vencimento >= perfil.encerradoEm) {
      break;
    }
    if (vencimento >= somarDias(hoje, -100)) {
      vencimentos.push(vencimento);
    }
    if (vencimento > hoje) {
      break;
    }
  }
  const vencidoEmAtraso =
    perfil.situacao === 'ativo' || perfil.situacao === 'cancelado'
      ? null
      : somarDias(hoje, -perfil.atraso);
  const proximo = vencimentos.find((v) => v >= hoje) ?? null;
  const guardado = {
    estado: 'ativo' as const,
    inicio: perfil.inicio,
    fim: fim ?? hoje,
    vencimentoEmAtraso: vencidoEmAtraso,
    proximoVencimento: perfil.situacao === 'cancelado' ? null : proximo,
    encerradoEm: null,
    motivoDoEncerramento: null,
    trancadoDesde: null,
    trancadoAte: null,
  };
  const avaliado =
    perfil.situacao === 'cancelado'
      ? {
          estado: 'encerrado' as const,
          encerradoEm: perfil.encerradoEm,
          motivoDoEncerramento: 'vigencia' as const,
        }
      : avaliarContrato(guardado, hoje, CONFIGURACAO_PADRAO);
  const contrato = await app.get(RepositorioDeContratos).criar({
    ...guardado,
    alunoId,
    planoId: plano.id,
    estado: avaliado.estado,
    encerradoEm: avaliado.encerradoEm,
    motivoDoEncerramento: avaliado.motivoDoEncerramento,
    valorTotalCentavos: plano.valorTotalCentavos,
    parcelas: plano.parcelas,
  });
  for (const limite of renovados.filter((dia) => dia >= somarDias(hoje, -120))) {
    await app.get(RepositorioDeContratos).registrarRenovacao({
      contratoId: contrato.id,
      alunoId,
      fimAnterior: limite,
      novoFim: mesmoDiaEmOutroMes(limite, plano.duracaoMeses),
      renovadoEm: somarDias(limite, -inteiro(aleatorio, 0, 4)),
    });
  }

  // --- parcelas e pagamentos (com a NFS-e de cada mensalidade paga) ---
  const parcelas = app.get(RepositorioDeParcelas);
  const pagamentos = app.get(RepositorioDePagamentos);
  const porPeriodo = new Map<DataCivil, NovaParcela[]>();
  const base = Math.floor(plano.valorTotalCentavos / plano.parcelas);
  for (const vencimento of vencimentos) {
    const meses =
      (Number(vencimento.slice(0, 4)) - Number(perfil.inicio.slice(0, 4))) * 12 +
      Number(vencimento.slice(5, 7)) -
      Number(perfil.inicio.slice(5, 7));
    const ciclo = Math.floor(meses / plano.duracaoMeses);
    const numero = meses - ciclo * plano.duracaoMeses + 1;
    if (numero > plano.parcelas) {
      continue;
    }
    const periodo = limiteDoCiclo(perfil, ciclo);
    const valorCentavos =
      numero === plano.parcelas ? plano.valorTotalCentavos - base * (plano.parcelas - 1) : base;
    porPeriodo.set(periodo, [
      ...(porPeriodo.get(periodo) ?? []),
      { numero, totalDeParcelas: plano.parcelas, valorCentavos, vencimento },
    ]);
  }
  for (const [periodo, doPeriodo] of porPeriodo) {
    await parcelas.criarCronograma({ contratoId: contrato.id, alunoId, periodo }, doPeriodo);
  }
  const notas = app.get(RepositorioDeNotas);
  let numeroDaNota = 20_000 + opcoes.codigo * 1000 + perfil.indice * 10;
  for (const parcela of await parcelas.doContrato(contrato.id)) {
    if (parcela.vencimento >= hoje) {
      continue;
    }
    if (parcela.vencimento === vencidoEmAtraso) {
      await parcelas.atualizar(parcela.id, { situacao: 'atrasada' });
      continue;
    }
    const pagoNoDia = somarDias(parcela.vencimento, -inteiro(aleatorio, 0, 3));
    const dia = pagoNoDia < perfil.inicio ? perfil.inicio : pagoNoDia;
    const confirmadoEm = emSaoPaulo(dia, hora(inteiro(aleatorio, 8 * 60, 20 * 60)));
    const forma = formaDoPagamento(perfil.forma, parcela.valorCentavos);
    const pagamento = await pagamentos.criar({
      parcelaId: parcela.id,
      cobrancaId: null,
      contratoId: contrato.id,
      alunoId,
      valorCentavos: parcela.valorCentavos,
      ...forma,
      origem: 'mensalidade',
      setor: setorDaOrigem('mensalidade'),
      emDuplicidade: false,
      provedor: null,
      idEventoExterno: null,
      confirmadoEm,
    });
    await parcelas.atualizar(parcela.id, {
      pagoCentavos: parcela.valorCentavos,
      situacao: 'paga',
    });
    if (contexto.fiscal) {
      const tipo = tipoDaOrigem('mensalidade');
      const competencia = competenciaDe(confirmadoEm);
      const totais = totaisDaNota(parcela.valorCentavos, contexto.fiscal.aliquotaIssPontosBase);
      const nota = await notas.criar({
        id: idDaNotaDoPagamento(tenantId, pagamento.id, tipo),
        tipo,
        pagamentoId: pagamento.id,
        parcelaId: parcela.id,
        alunoId,
        origem: 'mensalidade',
        tomadorNome: perfil.nome,
        tomadorCpf: perfil.cpf,
        descricao: descricaoDaNota('mensalidade', competencia, plano.nome),
        codigoDoServico: contexto.fiscal.codigoDoServico,
        competencia,
        valorCentavos: totais.valorCentavos,
        aliquotaIssPontosBase: totais.aliquotaIssPontosBase,
        issCentavos: totais.issCentavos,
        retencoesCentavos: totais.retencoesCentavos,
        formaDePagamento: forma.forma,
        enviarAoAluno: false,
        anexarArquivos: true,
        registradaNaFicha: true,
      });
      if (nota) {
        await notas.atualizar(nota.id, {
          situacao: 'emitida',
          tentativas: 1,
          numero: String(numeroDaNota++),
          emitidaEm: confirmadoEm,
        });
      }
    }
  }

  await app
    .get(RepositorioDeAcessos)
    .criarEmLote(acessosDoAluno(cenario, perfil, alunoId, contexto.unidadeId));
  if (opcoes.loja && contexto.produtos.length > 0 && perfil.indice % 3 === 1) {
    await semearPedidos(cenario, contexto, perfil, alunoId);
  }
  if (opcoes.saude && perfil.indice % 3 === 0 && perfil.situacao !== 'cancelado') {
    await semearAvaliacoes(cenario, contexto, perfil, alunoId);
  }
  if (opcoes.nutricao && perfil.indice % 4 === 1 && perfil.situacao !== 'cancelado') {
    await semearConsultas(cenario, contexto, perfil, alunoId);
  }
  if (opcoes.personal && perfil.indice % 6 === 2 && perfil.situacao === 'ativo') {
    await semearPersonal(cenario, contexto, perfil, alunoId);
  }
  return alunoId;
}

/** Entradas e saídas dos últimos 90 dias, no turno do aluno, até o último treino. */
function acessosDoAluno(
  cenario: Cenario,
  perfil: Perfil,
  alunoId: string,
  unidadeId: string,
): NovoAcesso[] {
  const { hoje, agora, opcoes } = cenario;
  const aleatorio = sorteio(`${opcoes.codigo}:${perfil.indice}:acessos`);
  const desde = [somarDias(hoje, -90), perfil.inicio].sort().at(-1) as DataCivil;
  const encerrou =
    perfil.situacao === 'cancelado'
      ? perfil.encerradoEm
      : perfil.situacao === 'encerrado_por_atraso'
        ? somarDias(hoje, -perfil.atraso + CONFIGURACAO_PADRAO.toleranciaDias)
        : null;
  const ultimo = encerrou ? somarDias(encerrou, -1) : somarDias(hoje, -perfil.ultimoTreino);
  const vencido = perfil.situacao === 'ativo' ? null : somarDias(hoje, -perfil.atraso);
  const metodo = pelosPesos(aleatorio, [
    ['facial', 60],
    ['biometria', 25],
    ['qr_code', 15],
  ] as const);
  const lista: NovoAcesso[] = [];
  const passagem = (
    instante: Date,
    direcao: 'entrada' | 'saida',
    resultado: ResultadoDeAcesso,
    motivo: MotivoDeNegacao | null,
  ): NovoAcesso => ({
    idDeOrigem: idDeterministico(
      `${opcoes.codigo}:${perfil.cpf}:${instante.toISOString()}:${direcao}`,
    ),
    unidadeId,
    alunoId,
    metodo,
    direcao,
    resultado,
    motivo,
    modalidade: null,
    dispositivoId: null,
    registradoEm: instante,
    registradoPor: null,
    observacao: null,
  });
  const dias = desde > ultimo ? [] : diasEntre(desde, ultimo);
  for (const dia of dias) {
    const chance = (perfil.vezesPorSemana / 6) * (diaDaSemana(dia) === 7 ? 0.25 : 1);
    if (dia !== ultimo && aleatorio() >= chance) {
      continue;
    }
    const [de, ate] = perfil.turno;
    const entrada = emSaoPaulo(dia, hora(inteiro(aleatorio, de, ate)));
    if (entrada >= agora) {
      continue;
    }
    const naTolerancia = vencido !== null && dia > vencido;
    lista.push(passagem(entrada, 'entrada', naTolerancia ? 'tolerancia' : 'liberado', null));
    const saida = new Date(entrada.getTime() + inteiro(aleatorio, 55, 100) * 60_000);
    if (saida < agora) {
      lista.push(passagem(saida, 'saida', 'liberado', null));
    }
  }
  // Quem teve o contrato encerrado ainda tenta entrar (hoje, se o turno já passou; senão, ontem):
  // é o que aparece nos negados do dia.
  const barrado =
    perfil.situacao === 'encerrado_por_atraso' ||
    (perfil.situacao === 'cancelado' && perfil.indice % 2 === 0);
  if (encerrou && barrado && encerrou < hoje) {
    const noTurno = hora(inteiro(aleatorio, ...perfil.turno));
    const instante = [emSaoPaulo(hoje, noTurno), emSaoPaulo(somarDias(hoje, -1), noTurno)].find(
      (quando) => quando < agora,
    ) as Date;
    lista.push(
      passagem(
        instante,
        'entrada',
        'negado',
        perfil.situacao === 'cancelado' ? 'contrato_encerrado' : 'mensalidade_em_atraso',
      ),
    );
  }
  return lista;
}

async function semearPedidos(
  cenario: Cenario,
  contexto: Contexto,
  perfil: Perfil,
  alunoId: string,
) {
  const { app, agora, opcoes } = cenario;
  const aleatorio = sorteio(`${opcoes.codigo}:${perfil.indice}:loja`);
  const pedidos = app.get(RepositorioDePedidos);
  const configuracao = app.get(RepositorioDeConfiguracaoDaLoja);
  const quantos = inteiro(aleatorio, 1, 3);
  for (let i = 0; i < quantos; i += 1) {
    // O último pedido de alguns ainda espera a retirada (pago nas últimas 30 horas).
    const aguardando = i === quantos - 1 && perfil.indice % 18 === 1;
    const horasAtras = aguardando ? inteiro(aleatorio, 2, 30) : inteiro(aleatorio, 40, 88 * 24);
    const criadoEm = new Date(agora.getTime() - horasAtras * 3_600_000);
    if (criadoEm < emSaoPaulo(perfil.inicio, '10:00')) {
      continue;
    }
    const escolhidos = [
      ...new Set([escolher(aleatorio, contexto.produtos), escolher(aleatorio, contexto.produtos)]),
    ];
    const itens = escolhidos.slice(0, inteiro(aleatorio, 1, escolhidos.length)).map((produto) => {
      const quantidade = produto.precoCentavos < 2000 ? inteiro(aleatorio, 1, 4) : 1;
      return {
        produtoId: produto.id,
        nome: produto.nome,
        quantidade,
        precoUnitarioCentavos: produto.precoCentavos,
        precoComDescontoCentavos: produto.precoCentavos,
        totalCentavos: produto.precoCentavos * quantidade,
      };
    });
    const total = itens.reduce((soma, item) => soma + item.totalCentavos, 0);
    const cartao = aleatorio() < 0.4;
    const pagamento = await app.get(RepositorioDePagamentos).criar({
      parcelaId: null,
      cobrancaId: null,
      contratoId: null,
      alunoId,
      valorCentavos: total,
      taxaCentavos: cartao ? Math.round((total * TAXA_DO_CARTAO_PB) / 10_000) : 0,
      forma: cartao ? 'cartao_credito' : 'pix',
      canal: 'balcao',
      origem: 'loja',
      setor: setorDaOrigem('loja'),
      emDuplicidade: false,
      provedor: null,
      idEventoExterno: null,
      confirmadoEm: criadoEm,
    });
    await pedidos.criar({
      numero: await configuracao.proximoNumero(),
      alunoId,
      itens,
      subtotalCentavos: total,
      descontoCentavos: 0,
      totalCentavos: total,
      desconto: null,
      entrega: 'retirada',
      forma: cartao ? 'balcao' : 'pix',
      situacao: aguardando ? 'aguardando_retirada' : 'entregue',
      motivoDoCancelamento: null,
      reservaAtiva: false,
      reservaExpiraEm: null,
      cobrancaId: null,
      pagamentoId: pagamento.id,
      pagoEm: criadoEm,
      retirarAte: prazoDeRetirada(criadoEm, 3),
      entregueEm: aguardando
        ? null
        : new Date(criadoEm.getTime() + inteiro(aleatorio, 5, 600) * 60_000),
      canceladoEm: null,
      criadoEm,
    });
  }
}

/** Duas ou três avaliações, a cada 6 a 10 semanas, com o peso e a gordura caindo aos poucos. */
async function semearAvaliacoes(
  cenario: Cenario,
  contexto: Contexto,
  perfil: Perfil,
  alunoId: string,
) {
  const { app, hoje, opcoes } = cenario;
  const avaliadores = contexto.equipe.filter((f) =>
    ['professor', 'nutricionista'].includes(f.cargo),
  );
  if (avaliadores.length === 0) {
    return;
  }
  const aleatorio = sorteio(`${opcoes.codigo}:${perfil.indice}:saude`);
  const consentimentos = app.get(Consentimentos);
  if (!(await consentimentos.elegivel(alunoId, 'dados_de_saude'))) {
    await consentimentos.registrar({
      alunoId,
      finalidade: 'dados_de_saude',
      decisao: 'aceite',
      origem: 'seed',
    });
  }
  const quantas = inteiro(aleatorio, 2, 3);
  const datas: DataCivil[] = [somarDias(hoje, -inteiro(aleatorio, 2, 45))];
  for (let i = 1; i < quantas; i += 1) {
    datas.unshift(somarDias(datas[0] as DataCivil, -inteiro(aleatorio, 42, 70)));
  }
  const alturaCm = inteiro(aleatorio, 156, 192);
  let pesoDecimos = Math.round(((alturaCm - 100) * inteiro(aleatorio, 85, 125)) / 10);
  let gorduraDecimos = inteiro(aleatorio, 150, 320);
  const avaliacoes = app.get(RepositorioDeAvaliacoes);
  for (const data of datas.filter((dia) => dia >= somarDias(perfil.inicio, -7))) {
    await avaliacoes.criar({
      alunoId,
      avaliadorId: escolher(aleatorio, avaliadores).id,
      data,
      alturaCm,
      pesoDecimos,
      gorduraDecimos,
      massaMagraDecimos: Math.round((pesoDecimos * (1000 - gorduraDecimos)) / 1000),
      cinturaDecimos: inteiro(aleatorio, 680, 1020),
      quadrilDecimos: null,
      bracoDecimos: null,
      restricoes: null,
      tipo: aleatorio() < 0.6 ? 'Bioimpedância' : 'Dobras cutâneas',
      mostrarNoApp: true,
      registradaPorId: null,
      criadaEm: emSaoPaulo(data, '10:00'),
    });
    pesoDecimos -= inteiro(aleatorio, 0, 18);
    gorduraDecimos -= inteiro(aleatorio, 3, 14);
  }
}

const VALOR_DA_CONSULTA_CENTAVOS = 15_000;

/** Uma ou duas consultas passadas (pagas no balcão) e, para alguns, a próxima já marcada. */
async function semearConsultas(
  cenario: Cenario,
  contexto: Contexto,
  perfil: Perfil,
  alunoId: string,
) {
  const { app, hoje, agora, opcoes } = cenario;
  const nutricionista = contexto.equipe.find((f) => f.cargo === 'nutricionista');
  if (!nutricionista) {
    return;
  }
  const consultas = app.get(RepositorioDeConsultas);
  const aleatorio = sorteio(`${opcoes.codigo}:${perfil.indice}:nutricao`);
  const horario = `${String(8 + (perfil.indice % 9)).padStart(2, '0')}:00`;
  const marcadas: { dia: DataCivil; passada: boolean }[] = [];
  for (let k = inteiro(aleatorio, 0, 1); k >= 0; k -= 1) {
    marcadas.push({ dia: somarDias(hoje, -(1 + (perfil.indice % 5) * 2 + 28 * k)), passada: true });
  }
  if (perfil.indice % 8 === 1) {
    marcadas.push({ dia: somarDias(hoje, 1 + (perfil.indice % 4)), passada: false });
  }
  let primeira = true;
  for (const { dia, passada } of marcadas) {
    const util = diaDaSemana(dia) >= 6 ? somarDias(dia, passada ? -2 : 2) : dia;
    const inicio = instanteDaAgenda(util, horario);
    const fimDaConsulta = new Date(inicio.getTime() + 60 * 60_000);
    if (
      util < perfil.inicio ||
      (await consultas.ocupado(nutricionista.id, { inicio, fim: fimDaConsulta }))
    ) {
      continue;
    }
    const faltou = passada && aleatorio() < 0.12;
    const consulta = await consultas.criar({
      alunoId,
      profissionalId: nutricionista.id,
      tipo: primeira ? 'primeira' : 'retorno',
      situacao: passada ? (faltou ? 'nao_compareceu' : 'realizada') : 'confirmada',
      inicio,
      fim: fimDaConsulta,
      origem: aleatorio() < 0.5 ? 'painel' : 'app',
      criadaEm: new Date(Math.min(inicio.getTime(), agora.getTime()) - 5 * 86_400_000),
    });
    primeira = false;
    if (passada && !faltou) {
      const pagamento = await app.get(RepositorioDePagamentos).criar({
        parcelaId: null,
        cobrancaId: null,
        contratoId: null,
        alunoId,
        valorCentavos: VALOR_DA_CONSULTA_CENTAVOS,
        taxaCentavos: 0,
        forma: 'pix',
        canal: 'balcao',
        origem: 'nutricao',
        setor: setorDaOrigem('nutricao'),
        profissionalId: nutricionista.id,
        emDuplicidade: false,
        provedor: null,
        idEventoExterno: null,
        confirmadoEm: inicio,
      });
      await consultas.atualizar(consulta.id, { checkInEm: inicio, pagamentoId: pagamento.id });
    }
  }
}

// Um horário por aluno de personal: não cruza com os do seed das telas (7h, 8h, 17h e 18h).
const HORARIOS_DO_PERSONAL = [
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '19:00',
  '20:00',
  '21:00',
];

/** Pacote pago, uma sessão por semana desde a compra e a próxima confirmada. */
async function semearPersonal(
  cenario: Cenario,
  contexto: Contexto,
  perfil: Perfil,
  alunoId: string,
) {
  const { app, hoje, opcoes } = cenario;
  const professores = contexto.equipe.filter((f) => f.cargo === 'professor');
  if (professores.length === 0) {
    return;
  }
  const ordem = Math.floor(perfil.indice / 6);
  const professor = professores[ordem % professores.length] as Funcionario;
  const horario = HORARIOS_DO_PERSONAL[ordem % HORARIOS_DO_PERSONAL.length] as string;
  const aleatorio = sorteio(`${opcoes.codigo}:${perfil.indice}:personal`);
  const oito = aleatorio() < 0.6;
  const sessoes = oito ? 8 : 4;
  const valorCentavos = oito ? 64_000 : 36_000;
  const compradoEm = somarDias(hoje, -inteiro(aleatorio, 3, oito ? 45 : 24));
  const dias: DataCivil[] = [];
  for (let dia = somarDias(compradoEm, 2); dias.length < sessoes; dia = somarDias(dia, 7)) {
    dias.push(diaDaSemana(dia) === 7 ? somarDias(dia, 1) : dia);
    if (dia >= hoje) {
      break;
    }
  }
  const realizadas = dias.filter((dia) => dia < hoje);
  const futura = dias.find((dia) => dia > hoje);
  const pagoEm = emSaoPaulo(compradoEm, '12:00');
  const pagamento = await app.get(RepositorioDePagamentos).criar({
    parcelaId: null,
    cobrancaId: null,
    contratoId: null,
    alunoId,
    valorCentavos,
    taxaCentavos: 0,
    forma: 'pix',
    canal: 'balcao',
    origem: 'personal' satisfies Origem,
    setor: setorDaOrigem('personal'),
    profissionalId: professor.id,
    emDuplicidade: false,
    provedor: null,
    idEventoExterno: null,
    confirmadoEm: pagoEm,
  });
  const pacotes = app.get(RepositorioDePacotes);
  const pacote = await pacotes.criar({
    alunoId,
    professorId: professor.id,
    sessoes,
    restantes: sessoes - realizadas.length - (futura ? 1 : 0),
    valorCentavos,
    compradoEm,
    venceEm: validadeDoPacote(compradoEm, CONFIGURACAO_PADRAO_DE_PERSONAL.validadeDias),
    situacao: 'aguardando_pagamento',
    cobrancaId: null,
    criadoEm: pagoEm,
  });
  await pacotes.atualizar(pacote.id, { situacao: 'ativo', pagamentoId: pagamento.id });
  const repositorio = app.get(RepositorioDeSessoes);
  for (const dia of [...realizadas, ...(futura ? [futura] : [])]) {
    const inicio = instanteDaAgenda(dia, horario);
    const sessao = await repositorio.criar({
      alunoId,
      professorId: professor.id,
      pacoteId: pacote.id,
      inicio,
      fim: new Date(inicio.getTime() + CONFIGURACAO_PADRAO_DE_PERSONAL.duracaoMinutos * 60_000),
      situacao: dia < hoje ? 'realizada' : 'confirmada',
      origem: 'painel',
      criadaEm: pagoEm,
    });
    if (dia < hoje) {
      await repositorio.atualizar(sessao.id, { checkInEm: inicio });
    }
  }
}

/**
 * Presenças (e algumas faltas) nas aulas passadas dos últimos 90 dias, desde a criação da aula, de
 * quem tem plano com a modalidade; nas aulas lotadas, a lista de espera; e reservas para a semana.
 * Uma transação por aula; a ocorrência que já tem aluno do volume fica como está.
 */
async function semearPresencas(
  cenario: Cenario,
  aula: Aula,
  frequentadores: ReadonlyArray<{ id: string; perfil: Perfil }>,
): Promise<void> {
  const { app, hoje, agora, opcoes } = cenario;
  const ocorrencias = app.get(RepositorioDeOcorrencias);
  const reservas = app.get(RepositorioDeReservas);
  const daAula = frequentadores.filter(({ perfil }) =>
    aula.modalidade === 'luta' ? ehDeLutas(perfil.plano) : ehDeAulas(perfil.plano),
  );
  if (daAula.length === 0) {
    return;
  }
  // Cada aluno escolhe metade das aulas que o plano permite.
  const fiel = daAula.filter(
    ({ perfil }) => sorteio(`${opcoes.codigo}:${perfil.indice}:${aula.nome}`)() < 0.5,
  );
  const ids = new Set(daAula.map(({ id }) => id));
  const criadaEm = aula.criadoEm.toISOString().slice(0, 10) as DataCivil;
  const desde = [somarDias(hoje, -90), criadaEm].sort().at(-1) as DataCivil;
  const ate = opcoes.aulasNoFuturo ? somarDias(hoje, 6) : somarDias(hoje, -1);
  for (const data of diasEntre(desde, ate)) {
    if (!aula.dias.includes(diaDaSemana(data))) {
      continue;
    }
    const inicio = instanteEmSaoPaulo(data, aula.horario);
    const passou = inicio < agora;
    const ocorrencia = await ocorrencias.travar({ aulaId: aula.id, data, inicio });
    const jaTem = await reservas.daOcorrencia(ocorrencia.id);
    if (jaTem.some((reserva) => ids.has(reserva.alunoId))) {
      continue;
    }
    const aleatorio = sorteio(`${opcoes.codigo}:${aula.nome}:${data}`);
    // De vez em quando a turma pequena lota (aulão, véspera de feriado) e sobra gente na espera.
    const cheio = passou && aula.vagas <= 16 && aleatorio() < 0.12;
    let ocupadas = jaTem.filter((r) =>
      ['reservada', 'presente', 'falta'].includes(r.situacao),
    ).length;
    for (const [ordem, { id, perfil }] of (cheio ? daAula : fiel).entries()) {
      const fora =
        data < perfil.inicio ||
        (perfil.encerradoEm !== null && data >= perfil.encerradoEm) ||
        (perfil.situacao === 'encerrado_por_atraso' && data > somarDias(hoje, -perfil.atraso));
      if (fora || aleatorio() > (cheio ? 0.97 : 0.55)) {
        continue;
      }
      const lotada = ocupadas >= aula.vagas;
      const entrouEm = new Date(inicio.getTime() - (26 - ordem) * 3_600_000);
      const reserva = await reservas.criar({
        ocorrenciaId: ocorrencia.id,
        alunoId: id,
        situacao: lotada ? 'na_fila' : 'reservada',
        origem: aleatorio() < 0.7 ? 'app' : 'recepcao',
        entrouEm,
      });
      if (!passou) {
        ocupadas += lotada ? 0 : 1;
        continue;
      }
      if (lotada) {
        await reservas.atualizar(reserva.id, {
          situacao: 'cancelada',
          motivoDoCancelamento: 'presenca_fechada',
          canceladaEm: inicio,
        });
        continue;
      }
      ocupadas += 1;
      const faltou = aleatorio() < 0.1;
      await reservas.atualizar(reserva.id, {
        situacao: faltou ? 'falta' : 'presente',
        presencaEm: faltou ? null : inicio,
        presencaOrigem: faltou ? null : 'equipe',
        professorId: faltou ? null : aula.professorId,
      });
    }
    if (passou && !ocorrencia.presencaFechadaEm) {
      await ocorrencias.atualizar(ocorrencia.id, { presencaFechadaEm: inicio });
    }
  }
}

const INTERESSES = [
  'Aula experimental',
  'Planos e preços',
  'Musculação',
  'Aulas coletivas',
  'Personal',
] as const;

/** Leads dos últimos 90 dias: os convertidos são alunos novos do volume; os demais, contatos soltos. */
async function semearLeads(
  cenario: Cenario,
  alunos: ReadonlyArray<{ id: string; perfil: Perfil }>,
): Promise<void> {
  const { app, agora, hoje, opcoes } = cenario;
  const leads = app.get(RepositorioDeLeads);
  const aleatorio = sorteio(`${opcoes.codigo}:leads`);
  const origem = (): OrigemDoLead =>
    pelosPesos<OrigemDoLead>(aleatorio, [
      ['marketing', 35],
      ['site', 25],
      ['balcao', 20],
      ['indicacao', 20],
    ]);
  const novos = alunos.filter(({ perfil }) => distancia(perfil.inicio, hoje) <= 88).slice(0, 9);
  for (const { id, perfil } of novos) {
    if ((await leads.porTelefone(perfil.telefone)).length > 0) {
      continue;
    }
    const criadoEm = emSaoPaulo(somarDias(perfil.inicio, -inteiro(aleatorio, 2, 9)), '11:00');
    const lead = await leads.criar({
      nome: perfil.nome,
      telefone: perfil.telefone,
      origem: origem(),
      interesse: escolher(aleatorio, INTERESSES),
      criadoEm,
    });
    await leads.atualizar(lead.id, {
      situacao: 'convertido',
      respondidoEm: new Date(criadoEm.getTime() + 3 * 3_600_000),
      convertidoEm: emSaoPaulo(perfil.inicio, '10:00'),
      alunoId: id,
    });
  }
  for (let k = 0; k < 18; k += 1) {
    const telefone = `119${String(60_000_000 + opcoes.codigo * 1000 + k)}`;
    const horasAtras = k < 3 ? inteiro(aleatorio, 1, 40) : inteiro(aleatorio, 48, 88 * 24);
    const criadoEm = new Date(agora.getTime() - horasAtras * 3_600_000);
    const situacao =
      k < 3
        ? 'novo'
        : pelosPesos(aleatorio, [
            ['respondido', 45],
            ['perdido', 35],
            ['novo', 20],
          ] as const);
    if ((await leads.porTelefone(telefone)).length > 0) {
      continue;
    }
    const lead = await leads.criar({
      nome: nomeDoVolume(opcoes.codigo, 500 + k),
      telefone,
      origem: origem(),
      interesse: escolher(aleatorio, INTERESSES),
      criadoEm,
    });
    const depois = new Date(criadoEm.getTime() + inteiro(aleatorio, 1, 20) * 3_600_000);
    if (situacao === 'respondido') {
      await leads.atualizar(lead.id, { situacao, respondidoEm: depois });
    }
    if (situacao === 'perdido') {
      await leads.atualizar(lead.id, { situacao, respondidoEm: depois, perdidoEm: depois });
    }
  }
}

const PUBLICACOES_DO_MES: ReadonlyArray<{
  titulo: string;
  texto: string;
  arte: ModeloDeArte;
  canais: CanalDePublicacao[];
  dia: number;
}> = [
  {
    titulo: 'Promoção de',
    texto: 'Matrícula grátis no plano trimestral',
    arte: 'promocao_do_mes',
    canais: ['instagram', 'facebook'],
    dia: 4,
  },
  {
    titulo: 'Aulão de',
    texto: 'Venha treinar com a gente no sábado',
    arte: 'aula_nova',
    canais: ['instagram'],
    dia: 17,
  },
];

/** Duas publicações por mês nos últimos três meses, com alcance, cliques e os contatos que vieram. */
async function semearMarketing(cenario: Cenario): Promise<void> {
  const { app, hoje, opcoes } = cenario;
  const publicacoes = app.get(RepositorioDePublicacoes);
  const contatos = app.get(RepositorioDeContatosDoMarketing);
  const leads = app.get(RepositorioDeLeads);
  const artes = app.get(Artes);
  const todas = (await publicacoes.listar({}, { limite: 200 })).itens;
  const existentes = new Set(todas.map((p) => p.titulo));
  // Um lead chega por uma publicação só.
  const comContato = new Set(
    (await contatos.dasPublicacoes(todas.map((p) => p.id))).map((contato) => contato.leadId),
  );
  const aleatorio = sorteio(`${opcoes.codigo}:marketing`);
  for (const meses of [2, 1, 0]) {
    const referencia = mesmoDiaEmOutroMes(hoje, -meses, 1);
    for (const modelo of PUBLICACOES_DO_MES) {
      const dia = mesmoDiaEmOutroMes(referencia, 0, modelo.dia);
      const titulo = `${modelo.titulo} ${nomeDoMes(dia)} de ${dia.slice(0, 4)}`;
      if (dia >= hoje || existentes.has(titulo)) {
        continue;
      }
      const quando = emSaoPaulo(dia, '10:00');
      const arte = {
        modeloDeArte: modelo.arte,
        titulo,
        texto: modelo.texto,
        imagemChave: null,
        usarIdentidade: true,
      };
      const publicada = await publicacoes.criar({
        ...arte,
        ...(await artes.gerar(arte, MARKETING_DO_SEED.identidade)),
        legenda: `${titulo}. ${modelo.texto}.`,
        legendas: {},
        canais: modelo.canais,
        situacao: 'publicada',
        agendadaPara: null,
        publicadaEm: quando,
        enviadaParaAprovacaoEm: null,
        aprovadaPor: null,
        aprovadaEm: emSaoPaulo(dia, '09:00'),
        entregas: modelo.canais.flatMap((canal) =>
          FORMATOS_DO_CANAL[canal].map((formato, indice) => ({
            canal,
            formato,
            idExterno: `volume_${canal}_${formato}_${dia}`,
            erro: null,
            alcance: indice === 0 ? inteiro(aleatorio, 1_500, 14_000) : 0,
            cliques: indice === 0 ? inteiro(aleatorio, 40, 450) : 0,
            metricasEm: new Date(quando.getTime() + 2 * 86_400_000).toISOString(),
          })),
        ),
        criadaPor: null,
        criadoEm: emSaoPaulo(somarDias(dia, -3), '15:00'),
      });
      // Os leads de marketing dos dias seguintes chegaram por esta publicação.
      const ate = emSaoPaulo(somarDias(dia, 13), '23:59');
      const vindos = (await leads.criadosEntre(quando, ate)).filter(
        (l) => l.origem === 'marketing',
      );
      for (const lead of vindos.filter((l) => !comContato.has(l.id))) {
        comContato.add(lead.id);
        await contatos.registrar({
          leadId: lead.id,
          publicacaoId: publicada.id,
          canal: escolher(aleatorio, modelo.canais),
          registradoEm: lead.criadoEm,
        });
      }
    }
  }
}

/** Aluguel, contas, manutenção e limpeza de cada mês dos últimos três que ainda não têm lançamento. */
async function semearLancamentos(cenario: Cenario): Promise<void> {
  const { app, hoje, opcoes } = cenario;
  const lancamentos = app.get(RepositorioDeLancamentos);
  const unidadeId = await lancamentos.unidadePadrao();
  const aleatorio = sorteio(`${opcoes.codigo}:lancamentos`);
  for (const meses of [3, 2, 1, 0]) {
    const primeiro = mesmoDiaEmOutroMes(hoje, -meses, 1);
    const ultimo = somarDias(mesmoDiaEmOutroMes(primeiro, 1, 1), -1);
    if ((await lancamentos.doPeriodo(primeiro, ultimo, {})).length > 0) {
      continue;
    }
    const mes = nomeDoMes(primeiro);
    const itens = [
      { dia: 5, categoria: 'aluguel', setor: null, fator: 1, descricao: `Aluguel de ${mes}` },
      { dia: 10, categoria: 'contas', setor: null, fator: 0.45, descricao: 'Água, luz e internet' },
      {
        dia: 15,
        categoria: 'outros',
        setor: 'musculacao',
        fator: 0.3,
        descricao: 'Manutenção de equipamentos',
      },
      { dia: 20, categoria: 'outros', setor: null, fator: 0.08, descricao: 'Material de limpeza' },
    ] as const;
    for (const item of itens) {
      const data = mesmoDiaEmOutroMes(primeiro, 0, item.dia);
      if (data > hoje) {
        continue;
      }
      const variacao = item.categoria === 'aluguel' ? 1 : 0.85 + aleatorio() * 0.3;
      await lancamentos.criar({
        tipo: 'despesa',
        categoria: item.categoria,
        setor: item.setor,
        valorCentavos: Math.round((opcoes.aluguelCentavos * item.fator * variacao) / 100) * 100,
        data,
        descricao: item.descricao,
        unidadeId,
        criadoPor: null,
      });
    }
  }
}

/** Aplica o volume numa academia; `naAcademia` abre uma transação nova do tenant a cada chamada. */
export async function semearVolume(
  app: App,
  tenantId: string,
  naAcademia: NaAcademia,
  opcoes: OpcoesDoVolume,
): Promise<void> {
  const relogio = app.get(Relogio);
  const cenario: Cenario = {
    app,
    opcoes,
    agora: relogio.agora(),
    hoje: relogio.hojeEm(FUSO_PADRAO),
    tenantId,
  };
  const contexto = await naAcademia(async (): Promise<Contexto> => {
    const funcionarios = app.get(RepositorioDeFuncionarios);
    const equipe = await funcionarios.ativosPorCargo([]);
    for (const funcionario of equipe) {
      const comissao = opcoes.comissoes[funcionario.nome];
      if (comissao && funcionario.comissaoPontosBase === 0) {
        await funcionarios.atualizar(funcionario.id, { comissaoPontosBase: comissao });
      }
    }
    const fiscal = await app.get(RepositorioDaConfiguracaoFiscal).obter();
    return {
      planos: (await app.get(RepositorioDePlanos).listar()).filter((plano) => plano.ativo),
      equipe,
      unidadeId: await app.get(RepositorioDeAlunos).unidadePadrao(),
      produtos: opcoes.loja
        ? (await app.get(RepositorioDeProdutos).todos()).filter((p) => p.ativo && p.estoque > 0)
        : [],
      fiscal: fiscal
        ? {
            codigoDoServico: fiscal.codigoDoServico,
            aliquotaIssPontosBase: fiscal.aliquotaIssPontosBase,
          }
        : null,
    };
  });
  if (contexto.planos.length === 0) {
    return;
  }
  const professores = contexto.equipe.filter((f) => f.cargo === 'professor');
  const alunos: { id: string; perfil: Perfil }[] = [];
  for (let indice = 0; indice < opcoes.quantidade; indice += 1) {
    const perfil = perfilDoAluno(opcoes, indice, cenario.hoje, contexto.planos, professores);
    const id = await naAcademia(() => semearAluno(cenario, contexto, perfil));
    alunos.push({ id, perfil });
  }
  const aulas = await naAcademia(() => app.get(RepositorioDeAulas).todas());
  for (const aula of aulas) {
    await naAcademia(() => semearPresencas(cenario, aula, alunos));
  }
  await naAcademia(() => semearLeads(cenario, alunos));
  if (opcoes.marketing) {
    await naAcademia(() => semearMarketing(cenario));
  }
  await naAcademia(() => semearLancamentos(cenario));
  // Os alertas de frequência que a rotina diária abriria hoje (sem mandar mensagem a ninguém).
  await naAcademia(() => app.get(AlertasDeFrequencia).verificar({ enviarMensagens: false }));
}

function idDaDemo(app: App): string {
  try {
    return app.get<Env>(ENV).DEMO_TENANT_ID;
  } catch {
    return process.env['DEMO_TENANT_ID'] ?? 'de300000-0000-4000-8000-000000000001';
  }
}

/**
 * Volume para os relatórios (E7) na Ritmo, na Forja e na demo. Roda depois de todos os seeds das
 * telas, que ficam como estão: os alunos do volume são outros (CPF 7<academia>…).
 */
export const seedDoVolume: ModuloDeSeed = {
  nome: 'volume',
  dependeDe: [
    'aulas',
    'loja',
    'notas',
    'lancamentos',
    'nutricao',
    'personal',
    'leads',
    'marketing',
    'demo',
    'forja',
  ],
  async executar(app, contexto) {
    const ritmo = await contexto.noTenant(async (tenantId) => tenantId);
    await semearVolume(app, ritmo, (corpo) => contexto.noTenant(() => corpo()), VOLUME_DA_RITMO);
    const tenants = app.get(RepositorioDeTenants);
    const executor = app.get(ExecutorDeTenant);
    for (const [slug, opcoes] of [
      [ACADEMIA_FORJA.slug, VOLUME_DA_FORJA],
      [ACADEMIA_DEMO.slug, VOLUME_DA_DEMO],
    ] as const) {
      const tenant = await tenants.porSlug(slug);
      const id = tenant?.id ?? (slug === ACADEMIA_DEMO.slug ? idDaDemo(app) : null);
      if (tenant && id) {
        await semearVolume(app, id, (corpo) => executor.runAsTenant(id, corpo), opcoes);
      }
    }
  },
};

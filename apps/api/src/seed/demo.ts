import type { INestApplicationContext } from '@nestjs/common';
import type { Env } from '../config/env';
import { ENV } from '../config/env.module';
import {
  RepositorioDeAlunos,
  RepositorioDeContratos,
  RepositorioDePlanos,
} from '../modules/alunos/application/portas';
import { diasEntre, somarDias } from '../modules/alunos/domain/datas';
import {
  CifraDeSenha,
  RepositorioDeCredenciaisDeAluno,
  RepositorioDeModulos,
  RepositorioDeTiposDeAcesso,
} from '../modules/autenticacao/application/portas';
import { TIPOS_PADRAO } from '../modules/autenticacao/domain/tipos-de-acesso';
import { RepositorioDeFuncionarios } from '../modules/funcionarios/application/portas';
import type { ChaveDoCargo } from '../modules/funcionarios/domain/funcionario';
import { RepositorioDeTenants } from '../modules/platform/application/portas';
import { Consentimentos } from '../modules/platform/application/protecao-de-dados';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../modules/platform/domain/relogio';
import { ContextoDoTenant } from '../modules/platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../modules/platform/infra/contexto/executor-de-tenant';
import {
  semearAulas,
  semearAvisos,
  semearLoja,
  semearPagamentos,
  semearSaude,
  semearTreinos,
} from './demo-conteudo';
import type { ModuloDeSeed } from './modulo-de-seed';
import { EMAIL_DO_ALUNO_DEMO } from '../modules/demo/domain/links';

/** A academia de demonstração: isolada por RLS, só com dados fictícios. */
export const ACADEMIA_DEMO = {
  slug: 'demo',
  nome: 'Academia Ritmo',
  corDestaque: '#22C98A',
  unidade: 'Unidade Centro',
} as const;

/** O aluno fictício da demonstração. A senha vem de `DEMO_ALUNO_SENHA`. */
export const ALUNO_DEMO = {
  nome: 'Pedro Almeida',
  cpf: '12345678909',
  email: EMAIL_DO_ALUNO_DEMO,
} as const;

const ALUNO_DESDE = new Date('2025-03-10T12:00:00Z');
const MENSALIDADE_CENTAVOS = 11900;
const DIAS_ATE_O_VENCIMENTO = 14;

const EQUIPE: ReadonlyArray<{ nome: string; cargo: ChaveDoCargo; telefone: string }> = [
  { nome: 'Diego Martins', cargo: 'professor', telefone: '11990000001' },
  { nome: 'Lia Fernandes', cargo: 'professor', telefone: '11990000002' },
  { nome: 'Camila Rocha', cargo: 'professor', telefone: '11990000003' },
  { nome: 'Renata Alves', cargo: 'nutricionista', telefone: '11990000004' },
];

/** O que cada grupo da demonstração recebe, já dentro da transação do tenant demo. */
export interface ContextoDaDemo {
  app: Pick<INestApplicationContext, 'get'>;
  alunoId: string;
  agora: Date;
  hoje: DataCivil;
  /** `nome → id` dos funcionários fictícios. */
  equipe: ReadonlyMap<string, string>;
}

async function tenantDemo(app: Pick<INestApplicationContext, 'get'>, id: string): Promise<string> {
  const tenants = app.get(RepositorioDeTenants);
  const existente = await tenants.porSlug(ACADEMIA_DEMO.slug);
  if (existente) {
    // Nunca grava dados de demonstração numa academia que não seja a configurada.
    if (existente.id !== id) {
      throw new Error(
        `Já existe a academia "${ACADEMIA_DEMO.slug}" com o id ${existente.id}, diferente de DEMO_TENANT_ID.`,
      );
    }
    return id;
  }
  if (await tenants.porId(id)) {
    throw new Error('DEMO_TENANT_ID já é o id de outra academia.');
  }
  await tenants.criarComUnidade({
    id,
    slug: ACADEMIA_DEMO.slug,
    nome: ACADEMIA_DEMO.nome,
    corDestaque: ACADEMIA_DEMO.corDestaque,
    nomeDaUnidade: ACADEMIA_DEMO.unidade,
  });
  return id;
}

async function semearAcademia(
  app: Pick<INestApplicationContext, 'get'>,
): Promise<Map<string, string>> {
  await app.get(RepositorioDeTenants).marcarConfigurada();
  await app.get(RepositorioDeTiposDeAcesso).garantirPadrao(TIPOS_PADRAO);
  const modulos = app.get(RepositorioDeModulos);
  const sobrescritas = await modulos.sobrescritas();
  for (const modulo of ['aulas', 'loja', 'saude'] as const) {
    if (sobrescritas[modulo] === undefined) {
      await modulos.sobrescrever(modulo, true);
    }
  }
  const funcionarios = app.get(RepositorioDeFuncionarios);
  const cadastrados = await funcionarios.ativosPorCargo([]);
  const equipe = new Map(cadastrados.map((f) => [f.nome, f.id]));
  for (const pessoa of EQUIPE) {
    if (!equipe.has(pessoa.nome)) {
      const criado = await funcionarios.criar({
        ...pessoa,
        cargoDescricao: null,
        email: null,
        tipoDeAcessoId: null,
        custoMensalCentavos: 0,
        usuarioId: null,
      });
      equipe.set(pessoa.nome, criado.id);
    }
  }
  return equipe;
}

/** Pedro, o plano mensal vencendo em 14 dias e os três pagamentos anteriores. */
async function semearAluno(
  app: Pick<INestApplicationContext, 'get'>,
  hoje: DataCivil,
  idAnterior?: string,
): Promise<string> {
  const alunos = app.get(RepositorioDeAlunos);
  const existente = await alunos.idPorEmail(ALUNO_DEMO.email);
  if (existente) {
    return existente;
  }
  const criado = await alunos.criar({
    ...ALUNO_DEMO,
    telefone: null,
    dataNascimento: null,
    professorId: null,
    objetivos: null,
    restricoes: null,
    leadId: null,
    unidadeId: await alunos.unidadePadrao(),
  });
  // "Aluno desde 2025": o repositório não recebe a data do cadastro. No reset, o id anterior volta.
  const id = idAnterior ?? criado.id;
  await app
    .get(ContextoDoTenant)
    .cliente()
    .aluno.update({ where: { id: criado.id }, data: { id, criadoEm: ALUNO_DESDE } });
  await app.get(Consentimentos).registrar({
    alunoId: id,
    finalidade: 'dados_de_saude',
    decisao: 'aceite',
    origem: 'seed',
  });

  const planos = app.get(RepositorioDePlanos);
  const plano =
    (await planos.porNome('Mensal')) ??
    (await planos.criar({
      nome: 'Mensal',
      valorTotalCentavos: MENSALIDADE_CENTAVOS,
      duracaoMeses: 1,
      parcelas: 1,
      formaDeCobranca: 'cartao_ou_pix',
      modalidades: ['Musculação', 'Aulas coletivas'],
      acessosPorSemana: null,
      renovacaoAutomatica: true,
      ativo: true,
    }));
  const fim = somarDias(hoje, DIAS_ATE_O_VENCIMENTO);
  const contrato = await app.get(RepositorioDeContratos).criar({
    alunoId: id,
    planoId: plano.id,
    estado: 'ativo',
    inicio: somarDias(fim, -30),
    fim,
    valorTotalCentavos: MENSALIDADE_CENTAVOS,
    parcelas: 1,
    vencimentoEmAtraso: null,
    proximoVencimento: fim,
    encerradoEm: null,
    motivoDoEncerramento: null,
    trancadoDesde: null,
    trancadoAte: null,
  });
  await semearPagamentos(app, {
    alunoId: id,
    contratoId: contrato.id,
    hoje,
    // Dia do vencimento, limitado ao 28 para existir em qualquer mês.
    diaDoMes: Math.min(Number(fim.slice(8)), 28),
    proximoVencimento: diasEntre(hoje, fim) > 0 ? fim : somarDias(hoje, 1),
    valorCentavos: MENSALIDADE_CENTAVOS,
  });
  return id;
}

/** A credencial existe sempre (a renovação da sessão a exige); a senha, só se foi informada. */
async function semearCredencial(
  app: Pick<INestApplicationContext, 'get'>,
  alunoId: string,
  senha: string | undefined,
): Promise<void> {
  const credenciais = app.get(RepositorioDeCredenciaisDeAluno);
  const atual = await credenciais.porAluno(alunoId);
  if (atual && (atual.senhaHash || !senha)) {
    return;
  }
  await credenciais.salvar({
    alunoId,
    senhaHash: senha ? await app.get(CifraDeSenha).cifrar(senha) : null,
  });
}

/**
 * Os apps de teste dos domínios não registram o ENV; nesse caso valem o padrão do tenant demo e
 * a senha do processo (sem senha, o seed não cria a credencial, como no app real).
 */
function lerEnv(
  app: Pick<INestApplicationContext, 'get'>,
): Pick<Env, 'DEMO_TENANT_ID' | 'DEMO_ALUNO_SENHA'> {
  try {
    return app.get<Env>(ENV);
  } catch {
    return {
      DEMO_TENANT_ID: process.env['DEMO_TENANT_ID'] ?? 'de300000-0000-4000-8000-000000000001',
      DEMO_ALUNO_SENHA: process.env['DEMO_ALUNO_SENHA'],
    };
  }
}

/**
 * Aplica a academia demo; o reset (D3) passa o id que o aluno tinha.
 */
export async function semearDemo(
  app: Pick<INestApplicationContext, 'get'>,
  idDoAlunoAnterior?: string,
): Promise<void> {
  const env = lerEnv(app);
  const relogio = app.get(Relogio);
  const agora = relogio.agora();
  const hoje = relogio.hojeEm(FUSO_PADRAO);
  const tenantId = await tenantDemo(app, env.DEMO_TENANT_ID);
  const noTenant = <T>(corpo: () => Promise<T>): Promise<T> =>
    app.get(ExecutorDeTenant).runAsTenant(tenantId, corpo);

  const equipe = await noTenant(() => semearAcademia(app));
  const alunoId = await noTenant(() => semearAluno(app, hoje, idDoAlunoAnterior));
  await noTenant(() => semearCredencial(app, alunoId, env.DEMO_ALUNO_SENHA));

  const demo: ContextoDaDemo = { app, alunoId, agora, hoje, equipe };
  for (const grupo of [semearTreinos, semearAulas, semearLoja, semearAvisos, semearSaude]) {
    await noTenant(() => grupo(demo));
  }
}

/**
 * Academia de demonstração (D1). Independe da Ritmo. Idempotente por grupo: o que já existe fica como
 * está. Cada grupo roda na própria transação do tenant demo. Em produção não há senha (o ambiente a
 * recusa) e o `pnpm seed` nem roda.
 */
export const seedDaDemo: ModuloDeSeed = {
  nome: 'demo',
  dependeDe: ['plataforma'],
  executar: (app) => semearDemo(app),
};

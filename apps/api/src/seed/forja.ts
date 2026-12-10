import type { INestApplicationContext } from '@nestjs/common';
import {
  RepositorioDeAlunos,
  RepositorioDeContratos,
  RepositorioDePlanos,
} from '../modules/alunos/application/portas';
import { somarDias } from '../modules/alunos/domain/datas';
import type { DadosDoPlano } from '../modules/alunos/domain/plano';
import {
  CifraDeSenha,
  RepositorioDeCredenciaisDeAluno,
  RepositorioDeModulos,
  RepositorioDeTiposDeAcesso,
} from '../modules/autenticacao/application/portas';
import { TIPOS_PADRAO } from '../modules/autenticacao/domain/tipos-de-acesso';
import { RepositorioDeFuncionarios } from '../modules/funcionarios/application/portas';
import { ARQUIVO_DO_LOGOTIPO_DA_FORJA } from '../modules/integracoes/domain/logotipos-de-exemplo';
import { RepositorioDeTenants } from '../modules/platform/application/portas';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../modules/platform/domain/relogio';
import { CAMINHO_DO_LOGOTIPO } from '../modules/platform/domain/tenant';
import { ExecutorDeTenant } from '../modules/platform/infra/contexto/executor-de-tenant';
import { SENHA_DO_SEED } from './autenticacao';
import { semearAulas, semearTreinos } from './demo-conteudo';
import type { ModuloDeSeed } from './modulo-de-seed';

/** A 2ª academia de exemplo do login único (sem subdomínio): cor e logotipo próprios. */
export const ACADEMIA_FORJA = {
  slug: 'forja',
  nome: 'Forja Fitness',
  corDestaque: '#E8431F',
  unidade: 'Zona Sul',
} as const;

/**
 * O aluno com cadastro na Ritmo E na Forja (mesmo e-mail, CPF e senha): o login cai na tela
 * "Escolha a academia". Botão "Aluno em 2 academias" do acesso de teste.
 */
export const ALUNO_EM_DUAS_ACADEMIAS = {
  nome: 'Lucas Andrade',
  cpf: '42871590397',
  email: 'lucas.andrade@email.com',
} as const;

const PLANOS_DA_FORJA: readonly DadosDoPlano[] = [
  plano('Mensal Forja', 9900, 1, 1, ['Musculação', 'Aulas coletivas']),
  plano('Trimestral Forja', 26700, 3, 3, ['Musculação', 'Aulas coletivas']),
];

const EQUIPE_DA_FORJA = [
  { nome: 'Bruno Teixeira', cargo: 'professor', telefone: '11980000001' },
  { nome: 'Paula Nogueira', cargo: 'recepcao', telefone: '11980000002' },
] as const;

function plano(
  nome: string,
  valorTotalCentavos: number,
  duracaoMeses: number,
  parcelas: number,
  modalidades: string[],
): DadosDoPlano {
  return {
    nome,
    valorTotalCentavos,
    duracaoMeses,
    parcelas,
    formaDeCobranca: 'cartao_ou_pix',
    modalidades,
    acessosPorSemana: null,
    renovacaoAutomatica: true,
    ativo: true,
  };
}

type App = Pick<INestApplicationContext, 'get'>;

/** A Forja já configurada, com logotipo de exemplo, módulo de aulas, planos e uma equipe mínima. */
async function semearAcademiaForja(app: App): Promise<Map<string, string>> {
  const tenants = app.get(RepositorioDeTenants);
  await tenants.marcarConfigurada();
  await tenants.atualizarIdentidade({
    nome: ACADEMIA_FORJA.nome,
    corDestaque: ACADEMIA_FORJA.corDestaque,
    logotipoUrl: `${CAMINHO_DO_LOGOTIPO}/${ARQUIVO_DO_LOGOTIPO_DA_FORJA}`,
  });
  await app.get(RepositorioDeTiposDeAcesso).garantirPadrao(TIPOS_PADRAO);
  const modulos = app.get(RepositorioDeModulos);
  if ((await modulos.sobrescritas()).aulas === undefined) {
    await modulos.sobrescrever('aulas', true);
  }
  const planos = app.get(RepositorioDePlanos);
  for (const dados of PLANOS_DA_FORJA) {
    if (!(await planos.porNome(dados.nome))) {
      await planos.criar(dados);
    }
  }
  const funcionarios = app.get(RepositorioDeFuncionarios);
  const equipe = new Map((await funcionarios.ativosPorCargo([])).map((f) => [f.nome, f.id]));
  for (const pessoa of EQUIPE_DA_FORJA) {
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

/** Lucas na academia do contexto: cadastro, senha do seed e contrato ativo no plano dado. */
async function semearLucas(app: App, hoje: DataCivil, nomeDoPlano: string): Promise<string> {
  const alunos = app.get(RepositorioDeAlunos);
  const id =
    (await alunos.idPorEmail(ALUNO_EM_DUAS_ACADEMIAS.email)) ??
    (
      await alunos.criar({
        ...ALUNO_EM_DUAS_ACADEMIAS,
        telefone: null,
        dataNascimento: null,
        professorId: null,
        objetivos: 'Hipertrofia',
        restricoes: null,
        leadId: null,
        unidadeId: await alunos.unidadePadrao(),
      })
    ).id;
  const credenciais = app.get(RepositorioDeCredenciaisDeAluno);
  if (!(await credenciais.porAluno(id))?.senhaHash) {
    await credenciais.salvar({
      alunoId: id,
      senhaHash: await app.get(CifraDeSenha).cifrar(SENHA_DO_SEED),
    });
  }
  const contratos = app.get(RepositorioDeContratos);
  const plano = await app.get(RepositorioDePlanos).porNome(nomeDoPlano);
  if (plano && (await contratos.doAluno(id)).length === 0) {
    const fim = somarDias(hoje, 20);
    await contratos.criar({
      alunoId: id,
      planoId: plano.id,
      estado: 'ativo',
      inicio: somarDias(fim, -30 * plano.duracaoMeses),
      fim,
      valorTotalCentavos: plano.valorTotalCentavos,
      parcelas: plano.parcelas,
      vencimentoEmAtraso: null,
      proximoVencimento: fim,
      encerradoEm: null,
      motivoDoEncerramento: null,
      trancadoDesde: null,
      trancadoAte: null,
    });
  }
  return id;
}

/**
 * Forja Fitness (login único, multi-academia) e o Lucas Andrade com cadastro, contrato e treino na
 * Ritmo e na Forja. Idempotente. Os cadastros passam pelos repositórios, que mantêm o índice global
 * de acesso; o e-mail e o CPF do Lucas apontam para as duas academias.
 */
export const seedDaForja: ModuloDeSeed = {
  nome: 'forja',
  dependeDe: ['plataforma', 'alunos', 'treinos', 'aulas'],
  async executar(app, contexto) {
    const relogio = app.get(Relogio);
    const agora = relogio.agora();
    const hoje = relogio.hojeEm(FUSO_PADRAO);
    const tenants = app.get(RepositorioDeTenants);
    const forja =
      (await tenants.porSlug(ACADEMIA_FORJA.slug)) ??
      (
        await tenants.criarComUnidade({
          slug: ACADEMIA_FORJA.slug,
          nome: ACADEMIA_FORJA.nome,
          corDestaque: ACADEMIA_FORJA.corDestaque,
          nomeDaUnidade: ACADEMIA_FORJA.unidade,
        })
      ).tenant;
    const naForja = <T>(corpo: () => Promise<T>): Promise<T> =>
      app.get(ExecutorDeTenant).runAsTenant(forja.id, corpo);

    const equipe = await naForja(() => semearAcademiaForja(app));
    const lucasNaForja = await naForja(() => semearLucas(app, hoje, 'Mensal Forja'));
    const naForjaComLucas = { app, alunoId: lucasNaForja, agora, hoje, equipe };
    await naForja(() => semearTreinos(naForjaComLucas));
    await naForja(() => semearAulas(naForjaComLucas));

    const lucasNaRitmo = await contexto.noTenant(() => semearLucas(app, hoje, 'Mensal'));
    await contexto.noTenant(() =>
      semearTreinos({ app, alunoId: lucasNaRitmo, agora, hoje, equipe: new Map() }),
    );
  },
};

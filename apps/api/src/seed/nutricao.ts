import { RepositorioDeAlunos } from '../modules/alunos/application/portas';
import { RepositorioDePagamentos } from '../modules/cobranca/application/portas';
import { setorDaOrigem } from '../modules/cobranca/domain/pagamento';
import { RepositorioDeFuncionarios } from '../modules/funcionarios/application/portas';
import { Consentimentos } from '../modules/platform/application/protecao-de-dados';
import type { DataCivil } from '../modules/platform/domain/relogio';
import {
  RepositorioDeConsultas,
  RepositorioDePlanosAlimentares,
} from '../modules/saude/application/portas-da-nutricao';
import { CONFIGURACAO_PADRAO_DE_NUTRICAO, instanteDaAgenda } from '../modules/saude/domain/agenda';
import type { SituacaoDaConsulta, TipoDeConsulta } from '../modules/saude/domain/consulta';
import type { SituacaoEscolhida } from '../modules/saude/domain/plano-alimentar';
import { ALUNO_DO_APP, ALUNOS_DO_SEED } from './alunos';
import type { ModuloDeSeed } from './modulo-de-seed';

const NUTRICIONISTA = 'Renata Alves';
const VALOR_DA_CONSULTA_CENTAVOS = 15000;

type ConsultaDoSeed = readonly [
  aluno: string,
  dia: string,
  horario: string,
  tipo: TipoDeConsulta,
  situacao: SituacaoDaConsulta,
];

/**
 * A semana de SaudeNutricao.html (16 a 20/11) e a segunda seguinte. Os nomes que a grade mostra e que
 * não são alunos do seed (Ana, Davi, Marta e Lucas) viram alunos que existem
 * (docs/design/inconsistencias.md). Juliana, sem consulta desde outubro, é o retorno pendente. As
 * realizadas foram pagas.
 */
export const CONSULTAS_DO_SEED: readonly ConsultaDoSeed[] = [
  ['Juliana Prado', '2026-10-05', '10:00', 'primeira', 'realizada'],
  ['Rafael Souza', '2026-11-16', '09:00', 'retorno', 'realizada'],
  ['Camila Duarte', '2026-11-16', '11:00', 'retorno', 'realizada'],
  ['Larissa Nunes', '2026-11-16', '14:00', 'retorno', 'realizada'],
  ['Juliana Prado', '2026-11-16', '16:00', 'retorno', 'cancelada'],
  ['Paulo Reis', '2026-11-17', '10:00', 'retorno', 'realizada'],
  ['Rafael Souza', '2026-11-17', '14:00', 'retorno', 'nao_compareceu'],
  ['Camila Duarte', '2026-11-17', '16:00', 'retorno', 'realizada'],
  ['Pedro Almeida', '2026-11-18', '09:00', 'retorno', 'realizada'],
  ['Rafael Souza', '2026-11-18', '11:00', 'retorno', 'cancelada'],
  ['Camila Duarte', '2026-11-18', '15:00', 'retorno', 'realizada'],
  ['Marina Costa', '2026-11-19', '14:00', 'primeira', 'confirmada'],
  ['Paulo Reis', '2026-11-19', '15:00', 'retorno', 'aguardando'],
  ['Larissa Nunes', '2026-11-20', '09:00', 'retorno', 'confirmada'],
  ['Pedro Almeida', '2026-11-20', '11:00', 'retorno', 'confirmada'],
  ['Bruno Lima', '2026-11-23', '10:00', 'primeira', 'confirmada'],
];

/** "Planos alimentares" de SaudeNutricao.html, do mais novo ao mais antigo. */
export const PLANOS_ALIMENTARES_DO_SEED: ReadonlyArray<{
  aluno: string;
  data: DataCivil;
  objetivo: string;
  kcal: number;
  situacao: SituacaoEscolhida;
}> = [
  {
    aluno: 'Marina Costa',
    data: '2026-11-12' as DataCivil,
    objetivo: 'Emagrecimento',
    kcal: 1600,
    situacao: 'ativo',
  },
  {
    aluno: 'Paulo Reis',
    data: '2026-11-10' as DataCivil,
    objetivo: 'Hipertrofia',
    kcal: 2900,
    situacao: 'ativo',
  },
  {
    aluno: 'Larissa Nunes',
    data: '2026-11-06' as DataCivil,
    objetivo: 'Manutenção',
    kcal: 1900,
    situacao: 'revisar',
  },
  {
    aluno: 'Pedro Almeida',
    data: '2026-11-03' as DataCivil,
    objetivo: 'Hipertrofia',
    kcal: 2700,
    situacao: 'ativo',
  },
];

/**
 * Consultas, pagamentos de origem `nutricao` e planos alimentares da Ritmo (o módulo já vem ligado
 * pelo seed `saude`). Grava pelos repositórios: não agenda lembretes nem publica eventos. Idempotente
 * por aluno e horário (consultas) e por aluno (planos).
 */
export const seedDaNutricao: ModuloDeSeed = {
  nome: 'nutricao',
  dependeDe: ['saude'],
  async executar(app, contexto) {
    const alunos = app.get(RepositorioDeAlunos);
    const funcionarios = app.get(RepositorioDeFuncionarios);
    const consultas = app.get(RepositorioDeConsultas);
    const planos = app.get(RepositorioDePlanosAlimentares);
    const pagamentos = app.get(RepositorioDePagamentos);
    const consentimentos = app.get(Consentimentos);
    await contexto.noTenant(async () => {
      const nutricionista = (await funcionarios.ativosPorCargo(['nutricionista'])).find(
        (f) => f.nome === NUTRICIONISTA,
      );
      if (!nutricionista) {
        throw new Error(`Seed da nutrição: ${NUTRICIONISTA} não foi encontrada.`);
      }
      const cpfDe = new Map<string, string>([
        ...ALUNOS_DO_SEED.map((aluno) => [aluno.nome, aluno.cpf] as const),
        [ALUNO_DO_APP.nome, ALUNO_DO_APP.cpf],
      ]);
      const idDoAluno = async (nome: string): Promise<string> => {
        const cpf = cpfDe.get(nome);
        const id = cpf ? await alunos.idPorCpf(cpf) : null;
        if (!id) {
          throw new Error(`Seed da nutrição: ${nome} não foi encontrado.`);
        }
        return id;
      };

      for (const [aluno, dia, horario, tipo, situacao] of CONSULTAS_DO_SEED) {
        const alunoId = await idDoAluno(aluno);
        const inicio = instanteDaAgenda(dia as DataCivil, horario);
        const existentes = await consultas.doAluno(alunoId);
        if (existentes.some((existente) => existente.inicio.getTime() === inicio.getTime())) {
          continue;
        }
        const consulta = await consultas.criar({
          alunoId,
          profissionalId: nutricionista.id,
          tipo,
          situacao,
          inicio,
          fim: new Date(inicio.getTime() + CONFIGURACAO_PADRAO_DE_NUTRICAO.duracaoMinutos * 60_000),
          origem: 'painel',
          criadaEm: new Date(inicio.getTime() - 7 * 24 * 60 * 60 * 1000),
        });
        if (situacao === 'cancelada') {
          await consultas.atualizar(consulta.id, {
            canceladaEm: new Date(inicio.getTime() - 48 * 60 * 60 * 1000),
            canceladaPor: 'equipe',
          });
        }
        if (situacao === 'realizada') {
          const pagamento = await pagamentos.criar({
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

      for (const dados of PLANOS_ALIMENTARES_DO_SEED) {
        const alunoId = await idDoAluno(dados.aluno);
        if ((await planos.resumosDoAluno(alunoId)).length > 0) {
          continue;
        }
        if (!(await consentimentos.elegivel(alunoId, 'dados_de_saude'))) {
          await consentimentos.registrar({
            alunoId,
            finalidade: 'dados_de_saude',
            decisao: 'aceite',
            origem: 'seed',
          });
        }
        const criadoEm = new Date(`${dados.data}T13:00:00Z`);
        await planos.criar({
          alunoId,
          profissionalId: nutricionista.id,
          objetivo: dados.objetivo,
          kcal: dados.kcal,
          orientacoes: null,
          situacao: dados.situacao,
          criadoEm,
          enviadoEm: criadoEm,
          registradoPorId: null,
        });
      }
    });
  },
};

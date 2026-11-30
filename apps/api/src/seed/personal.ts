import { RepositorioDeAlunos } from '../modules/alunos/application/portas';
import { RepositorioDePagamentos } from '../modules/cobranca/application/portas';
import { setorDaOrigem } from '../modules/cobranca/domain/pagamento';
import { RepositorioDeFuncionarios } from '../modules/funcionarios/application/portas';
import type { DataCivil } from '../modules/platform/domain/relogio';
import {
  RepositorioDePacotes,
  RepositorioDeSessoes,
} from '../modules/saude/application/portas-do-personal';
import { instanteDaAgenda } from '../modules/saude/domain/agenda';
import {
  CONFIGURACAO_PADRAO_DE_PERSONAL,
  type SituacaoDaSessao,
  validadeDoPacote,
} from '../modules/saude/domain/personal';
import { ALUNO_DO_APP, ALUNOS_DO_SEED } from './alunos';
import type { ModuloDeSeed } from './modulo-de-seed';

type SessaoDoSeed = readonly [dia: string, horario: string, situacao: SituacaoDaSessao];

interface PacoteDoSeed {
  aluno: string;
  professor: string;
  compradoEm: string;
  sessoes: number;
  /** Já sem as sessões marcadas abaixo. */
  restantes: number;
  valorCentavos: number;
  agenda: readonly SessaoDoSeed[];
}

/**
 * Os pacotes e as próximas sessões de SaudePersonal.html (relógio de 19/11). A sessão de "Sex" é a
 * de 27/11, porque 20/11 já aparece como "Amanhã" (docs/design/inconsistencias.md).
 */
export const PACOTES_DO_SEED: readonly PacoteDoSeed[] = [
  {
    aluno: 'Pedro Almeida',
    professor: 'Diego Martins',
    compradoEm: '2026-09-14',
    sessoes: 8,
    restantes: 2,
    valorCentavos: 64000,
    agenda: [
      ['2026-11-17', '17:00', 'realizada'],
      ['2026-11-19', '17:00', 'confirmada'],
    ],
  },
  {
    aluno: 'Marina Costa',
    professor: 'Lia Fernandes',
    compradoEm: '2026-10-26',
    sessoes: 4,
    restantes: 3,
    valorCentavos: 36000,
    agenda: [['2026-11-19', '18:00', 'confirmada']],
  },
  {
    aluno: 'Paulo Reis',
    professor: 'Diego Martins',
    compradoEm: '2026-11-03',
    sessoes: 8,
    restantes: 6,
    valorCentavos: 64000,
    agenda: [
      ['2026-11-18', '07:00', 'realizada'],
      ['2026-11-20', '07:00', 'aguardando'],
    ],
  },
  {
    aluno: 'Larissa Nunes',
    professor: 'Camila Rocha',
    compradoEm: '2026-11-09',
    sessoes: 4,
    restantes: 1,
    valorCentavos: 36000,
    agenda: [
      ['2026-11-12', '08:00', 'realizada'],
      ['2026-11-16', '08:00', 'realizada'],
      ['2026-11-27', '08:00', 'confirmada'],
    ],
  },
];

/**
 * Pacotes pagos (pagamento de origem `personal`, atribuído ao professor) e sessões da Ritmo. Grava
 * pelos repositórios: não agenda lembretes nem publica eventos. Idempotente por aluno.
 */
export const seedDoPersonal: ModuloDeSeed = {
  nome: 'personal',
  dependeDe: ['saude'],
  async executar(app, contexto) {
    const alunos = app.get(RepositorioDeAlunos);
    const funcionarios = app.get(RepositorioDeFuncionarios);
    const pacotes = app.get(RepositorioDePacotes);
    const sessoes = app.get(RepositorioDeSessoes);
    const pagamentos = app.get(RepositorioDePagamentos);
    await contexto.noTenant(async () => {
      const professores = new Map(
        (await funcionarios.ativosPorCargo(['professor'])).map((f) => [f.nome, f.id]),
      );
      const cpfDe = new Map<string, string>([
        ...ALUNOS_DO_SEED.map((aluno) => [aluno.nome, aluno.cpf] as const),
        [ALUNO_DO_APP.nome, ALUNO_DO_APP.cpf],
      ]);
      for (const dados of PACOTES_DO_SEED) {
        const cpf = cpfDe.get(dados.aluno);
        const alunoId = cpf ? await alunos.idPorCpf(cpf) : null;
        const professorId = professores.get(dados.professor);
        if (!alunoId || !professorId) {
          throw new Error(
            `Seed do personal: ${dados.aluno} ou ${dados.professor} não foi encontrado.`,
          );
        }
        if ((await pacotes.doAluno(alunoId)).length > 0) {
          continue;
        }
        const compradoEm = dados.compradoEm as DataCivil;
        const pagoEm = new Date(`${compradoEm}T13:00:00Z`);
        const pagamento = await pagamentos.criar({
          parcelaId: null,
          cobrancaId: null,
          contratoId: null,
          alunoId,
          valorCentavos: dados.valorCentavos,
          taxaCentavos: 0,
          forma: 'pix',
          canal: 'balcao',
          origem: 'personal',
          setor: setorDaOrigem('personal'),
          profissionalId: professorId,
          emDuplicidade: false,
          provedor: null,
          idEventoExterno: null,
          confirmadoEm: pagoEm,
        });
        const pacote = await pacotes.criar({
          alunoId,
          professorId,
          sessoes: dados.sessoes,
          restantes: dados.restantes,
          valorCentavos: dados.valorCentavos,
          compradoEm,
          venceEm: validadeDoPacote(compradoEm, CONFIGURACAO_PADRAO_DE_PERSONAL.validadeDias),
          situacao: 'aguardando_pagamento',
          cobrancaId: null,
          criadoEm: pagoEm,
        });
        await pacotes.atualizar(pacote.id, { situacao: 'ativo', pagamentoId: pagamento.id });
        for (const [dia, horario, situacao] of dados.agenda) {
          const inicio = instanteDaAgenda(dia as DataCivil, horario);
          const sessao = await sessoes.criar({
            alunoId,
            professorId,
            pacoteId: pacote.id,
            inicio,
            fim: new Date(
              inicio.getTime() + CONFIGURACAO_PADRAO_DE_PERSONAL.duracaoMinutos * 60_000,
            ),
            situacao,
            origem: 'painel',
            criadaEm: pagoEm,
          });
          if (situacao === 'realizada') {
            await sessoes.atualizar(sessao.id, { checkInEm: inicio });
          }
        }
      }
    });
  },
};

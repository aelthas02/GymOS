import { RepositorioDeAlunos } from '../modules/alunos/application/portas';
import { somarDias } from '../modules/alunos/domain/datas';
import { RepositorioDeModulos } from '../modules/autenticacao/application/portas';
import {
  RepositorioDeAulas,
  RepositorioDeOcorrencias,
  RepositorioDeReservas,
} from '../modules/aulas/application/portas';
import {
  type CorDeAula,
  datasDaAula,
  instanteEmSaoPaulo,
  type ModalidadeDeAula,
} from '../modules/aulas/domain/aula';
import { RepositorioDeFuncionarios } from '../modules/funcionarios/application/portas';
import type { DataCivil } from '../modules/platform/domain/relogio';
import { ALUNOS_DO_SEED, HOJE_DO_SEED } from './alunos';
import type { ModuloDeSeed } from './modulo-de-seed';

interface AulaDoSeed {
  nome: string;
  modalidade: ModalidadeDeAula;
  professor: string;
  /** 1 é segunda-feira. */
  dias: number[];
  horario: string;
  vagas: number;
  cor: CorDeAula;
}

/**
 * As seis primeiras são as de AulasCadastradas.html; as demais variam a grade para cada dia, de
 * segunda a sábado, ser diferente. Segunda e quinta (o dia de referência) ficam como nas telas. Como a
 * aula tem um horário só, o sábado tem aulas próprias (docs/design/inconsistencias.md). "Marcos" não é
 * professor na equipe: as lutas são do Diego.
 */
export const AULAS_DO_SEED: readonly AulaDoSeed[] = [
  aula('CrossFit', 'coletiva', 'Diego Martins', [1, 2, 4], '06:30', 22, 'laranja'),
  aula('Spinning', 'coletiva', 'Lia Fernandes', [1, 3, 5], '18:30', 26, 'azul'),
  aula('Zumba', 'coletiva', 'Camila Rocha', [1, 3], '19:30', 22, 'roxo'),
  aula('Pilates', 'coletiva', 'Lia Fernandes', [1, 3, 5], '07:30', 14, 'verde'),
  aula('Jiu-Jitsu', 'luta', 'Diego Martins', [2], '19:30', 20, 'amarelo'),
  aula('Muay thai', 'luta', 'Diego Martins', [4], '19:30', 18, 'vermelho'),
  aula('Funcional', 'coletiva', 'Camila Rocha', [2, 5], '12:00', 20, 'verde'),
  aula('Yoga', 'coletiva', 'Lia Fernandes', [2], '08:00', 15, 'azul'),
  aula('Boxe', 'luta', 'Diego Martins', [3, 5], '20:30', 16, 'vermelho'),
  aula('Cross training', 'coletiva', 'Diego Martins', [6], '09:00', 20, 'laranja'),
  aula('Ritmos', 'coletiva', 'Camila Rocha', [6], '10:00', 24, 'roxo'),
];

function aula(
  nome: string,
  modalidade: ModalidadeDeAula,
  professor: string,
  dias: number[],
  horario: string,
  vagas: number,
  cor: CorDeAula,
): AulaDoSeed {
  return { nome, modalidade, professor, dias, horario, vagas, cor };
}

/** Só quem tem plano com a aula: Marina (Semestral, "Aulas") e Larissa (Anual, Spinning e lutas). */
const FREQUENTADORES: Readonly<Record<string, readonly string[]>> = {
  'Marina Costa': ['CrossFit', 'Pilates', 'Zumba'],
  'Larissa Nunes': ['Spinning', 'Muay thai'],
};

const INICIO_DA_GRADE = '2026-10-01';
/** A segunda-feira seguinte ao dia de referência: o Spinning fica sem professor. */
export const DIA_SEM_PROFESSOR = '2026-11-23' as DataCivil;

/**
 * Liga o módulo extra `aulas` na Ritmo (o plano base não o traz) e cria a grade, as presenças das
 * últimas duas semanas e as reservas até a semana seguinte. Idempotente: não mexe num módulo já
 * ligado ou desligado à mão e acha a aula pelo nome; as reservas só nascem com a aula. Dia de
 * referência: 19/11/2026.
 */
export const seedDasAulas: ModuloDeSeed = {
  nome: 'aulas',
  dependeDe: ['funcionarios', 'alunos'],
  async executar(app, contexto) {
    const aulas = app.get(RepositorioDeAulas);
    const ocorrencias = app.get(RepositorioDeOcorrencias);
    const reservas = app.get(RepositorioDeReservas);
    const alunos = app.get(RepositorioDeAlunos);
    const funcionarios = app.get(RepositorioDeFuncionarios);
    const modulos = app.get(RepositorioDeModulos);
    await contexto.noTenant(async () => {
      if ((await modulos.sobrescritas()).aulas === undefined) {
        await modulos.sobrescrever('aulas', true);
      }
      const professores = new Map(
        (await funcionarios.ativosPorCargo(['professor'])).map((f) => [f.nome, f.id]),
      );
      const frequentadores: { id: string; aulas: readonly string[] }[] = [];
      for (const [nome, doAluno] of Object.entries(FREQUENTADORES)) {
        const cpf = ALUNOS_DO_SEED.find((item) => item.nome === nome)?.cpf;
        const id = cpf ? await alunos.idPorCpf(cpf) : null;
        if (!id) {
          throw new Error(`Seed de aulas: o aluno ${nome} não foi encontrado.`);
        }
        frequentadores.push({ id, aulas: doAluno });
      }
      for (const dados of AULAS_DO_SEED) {
        if (await aulas.porNome(dados.nome)) {
          continue;
        }
        const professorId = professores.get(dados.professor) ?? null;
        const criada = await aulas.criar({
          nome: dados.nome,
          modalidade: dados.modalidade,
          professorId,
          dias: dados.dias,
          horario: dados.horario,
          duracaoMinutos: 50,
          vagas: dados.vagas,
          exigirReserva: true,
          listaDeEspera: true,
          notificar: true,
          notificarMinutosAntes: 15,
          cor: dados.cor,
          criadoEm: new Date(`${INICIO_DA_GRADE}T12:00:00Z`),
        });
        const datas = datasDaAula(criada, somarDias(HOJE_DO_SEED, -14), DIA_SEM_PROFESSOR);
        for (const data of datas) {
          const inicio = instanteEmSaoPaulo(data, dados.horario);
          const passou = data < HOJE_DO_SEED;
          const ocorrencia = await ocorrencias.travar({ aulaId: criada.id, data, inicio });
          if (passou) {
            await ocorrencias.atualizar(ocorrencia.id, { presencaFechadaEm: inicio });
          }
          if (dados.nome === 'Spinning' && data === DIA_SEM_PROFESSOR) {
            await ocorrencias.atualizar(ocorrencia.id, { semProfessor: true });
          }
          for (const frequentador of frequentadores) {
            if (!frequentador.aulas.includes(dados.nome)) {
              continue;
            }
            const reserva = await reservas.criar({
              ocorrenciaId: ocorrencia.id,
              alunoId: frequentador.id,
              situacao: 'reservada',
              origem: 'app',
              entrouEm: new Date(inicio.getTime() - 86_400_000),
            });
            if (passou) {
              await reservas.atualizar(reserva.id, {
                situacao: 'presente',
                presencaEm: inicio,
                presencaOrigem: 'equipe',
                professorId,
              });
            }
          }
        }
      }
    });
  },
};

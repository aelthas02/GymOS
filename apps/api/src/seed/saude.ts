import { RepositorioDeAlunos } from '../modules/alunos/application/portas';
import { RepositorioDeModulos } from '../modules/autenticacao/application/portas';
import { RepositorioDeFuncionarios } from '../modules/funcionarios/application/portas';
import { Consentimentos } from '../modules/platform/application/protecao-de-dados';
import type { DataCivil } from '../modules/platform/domain/relogio';
import { RepositorioDeAvaliacoes } from '../modules/saude/application/portas';
import type { Medidas } from '../modules/saude/domain/avaliacao';
import { ALUNO_DO_APP, ALUNOS_DO_SEED } from './alunos';
import { semearMetaDoAluno } from './meta-do-acompanhamento';
import type { ModuloDeSeed } from './modulo-de-seed';

interface AvaliacaoDoSeed {
  aluno: string;
  avaliador: string;
  data: DataCivil;
  medidas: Partial<Medidas> & Pick<Medidas, 'pesoDecimos' | 'alturaCm'>;
  restricoes?: string;
}

/**
 * As avaliações de SaudeAvaliacoes.html (a mais recente de cada aluno), com as medidas do formulário
 * na do Pedro. A anterior dele dá as variações de AlunoSaude.html (-1,2 kg, -0,8% e +0,6 kg). A
 * gordura é a do profissional, 18,2% (docs/design/inconsistencias.md).
 */
export const AVALIACOES_DO_SEED: readonly AvaliacaoDoSeed[] = [
  {
    aluno: 'Pedro Almeida',
    avaliador: 'Renata Alves',
    data: '2026-08-12' as DataCivil,
    medidas: { pesoDecimos: 836, alturaCm: 178, gorduraDecimos: 190, massaMagraDecimos: 668 },
  },
  {
    aluno: 'Pedro Almeida',
    avaliador: 'Renata Alves',
    data: '2026-11-12' as DataCivil,
    medidas: {
      pesoDecimos: 824,
      alturaCm: 178,
      gorduraDecimos: 182,
      massaMagraDecimos: 674,
      cinturaDecimos: 860,
      quadrilDecimos: 980,
      bracoDecimos: 360,
    },
    restricoes: 'Lesão leve no ombro direito',
  },
  {
    aluno: 'Marina Costa',
    avaliador: 'Renata Alves',
    data: '2026-11-05' as DataCivil,
    medidas: { pesoDecimos: 610, alturaCm: 165, gorduraDecimos: 248 },
  },
  {
    aluno: 'Paulo Reis',
    avaliador: 'Diego Martins',
    data: '2026-10-28' as DataCivil,
    medidas: { pesoDecimos: 783, alturaCm: 176, gorduraDecimos: 169 },
  },
  {
    aluno: 'Larissa Nunes',
    avaliador: 'Camila Rocha',
    data: '2026-08-02' as DataCivil,
    medidas: { pesoDecimos: 587, alturaCm: 168, gorduraDecimos: 231 },
  },
  {
    aluno: 'Bruno Lima',
    avaliador: 'Diego Martins',
    data: '2026-09-15' as DataCivil,
    medidas: { pesoDecimos: 902, alturaCm: 183, gorduraDecimos: 224 },
    restricoes: 'Joelho sensível',
  },
];

/**
 * A meta do Pedro no acompanhamento: gordura de 19% (avaliação de agosto) para 17,5% até abril. Com a
 * de novembro (18,2%), fica "dentro do prazo" e o PDF mostra a barra a pouco mais da metade.
 */
export const META_DO_PEDRO = {
  tipo: 'gordura',
  exercicio: null,
  valorInicial: 19,
  valorAlvo: 17.5,
  inicio: '2026-08-12' as DataCivil,
  prazo: '2027-04-30' as DataCivil,
} as const;

/**
 * Liga o módulo Saúde na Ritmo e grava as avaliações, cada uma com o consentimento `dados_de_saude`
 * do aluno. Idempotente por aluno e data. Grava pelo repositório: o seed não agenda lembretes.
 */
export const seedDaSaude: ModuloDeSeed = {
  nome: 'saude',
  dependeDe: ['funcionarios', 'alunos'],
  async executar(app, contexto) {
    const modulos = app.get(RepositorioDeModulos);
    const avaliacoes = app.get(RepositorioDeAvaliacoes);
    const consentimentos = app.get(Consentimentos);
    const alunos = app.get(RepositorioDeAlunos);
    const funcionarios = app.get(RepositorioDeFuncionarios);
    await contexto.noTenant(async () => {
      if ((await modulos.sobrescritas()).saude === undefined) {
        await modulos.sobrescrever('saude', true);
      }
      const equipe = new Map(
        (await funcionarios.ativosPorCargo(['professor', 'nutricionista'])).map((f) => [
          f.nome,
          f.id,
        ]),
      );
      const cpfDe = new Map<string, string>([
        ...ALUNOS_DO_SEED.map((aluno) => [aluno.nome, aluno.cpf] as const),
        [ALUNO_DO_APP.nome, ALUNO_DO_APP.cpf],
      ]);
      for (const dados of AVALIACOES_DO_SEED) {
        const cpf = cpfDe.get(dados.aluno);
        const alunoId = cpf ? await alunos.idPorCpf(cpf) : null;
        const avaliadorId = equipe.get(dados.avaliador);
        if (!alunoId || !avaliadorId) {
          throw new Error(
            `Seed da saúde: ${dados.aluno} ou ${dados.avaliador} não foi encontrado.`,
          );
        }
        const existentes = await avaliacoes.resumosDoAluno(alunoId);
        if (existentes.some((existente) => existente.data === dados.data)) {
          continue;
        }
        const criadaEm = new Date(`${dados.data}T13:00:00Z`);
        if (!(await consentimentos.elegivel(alunoId, 'dados_de_saude'))) {
          await consentimentos.registrar({
            alunoId,
            finalidade: 'dados_de_saude',
            decisao: 'aceite',
            origem: 'seed',
          });
        }
        await avaliacoes.criar({
          gorduraDecimos: null,
          massaMagraDecimos: null,
          cinturaDecimos: null,
          quadrilDecimos: null,
          bracoDecimos: null,
          ...dados.medidas,
          alunoId,
          avaliadorId,
          data: dados.data,
          restricoes: dados.restricoes ?? null,
          mostrarNoApp: true,
          registradaPorId: null,
          criadaEm,
        });
      }
      const pedro = await alunos.idPorCpf(cpfDe.get('Pedro Almeida') ?? '');
      const professor = (await funcionarios.ativosPorCargo(['professor'])).find(
        (funcionario) => funcionario.nome === 'Diego Martins',
      );
      if (pedro) {
        await semearMetaDoAluno(
          app,
          pedro,
          professor?.usuarioId ?? professor?.id ?? pedro,
          { ...META_DO_PEDRO },
          new Date('2026-11-12T13:00:00Z'),
        );
      }
    });
  },
};

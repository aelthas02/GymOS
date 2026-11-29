import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from '../../acesso/testing/sessao.fixture';

const id = (n: number): string => `5f0b5a52-0f6a-4d6b-9d37-6f0f7d6d${String(n).padStart(4, '0')}`;

/** Rafael de `Main.html`: o mesmo id da conversa de `RecepcaoFalar.html`. */
export const RAFAEL = id(1);

const pendencia = (
  n: number,
  prioridade: Schemas['PendenciaDoInicioDto']['prioridade'],
  titulo: string,
  detalhe: string,
  badge: string,
  acao: Schemas['AcaoDaPendenciaDto'],
): Schemas['PendenciaDoInicioDto'] => ({
  id: `pendencia:${n}`,
  tipo: 'fixture',
  prioridade,
  data: '2026-11-19',
  titulo,
  detalhe,
  badge,
  acao,
});

const cobrar = (alunoId: string): Schemas['AcaoDaPendenciaDto'] => ({
  rotulo: 'Cobrar',
  rota: '/recepcao/falar',
  parametros: { aluno: alunoId },
});

const pendencias: Schemas['PendenciaDoInicioDto'][] = [
  pendencia(
    1,
    'urgente',
    'Mensalidade em atraso',
    'Rafael Souza, 6 dias de atraso',
    'Atrasado',
    cobrar(RAFAEL),
  ),
  pendencia(
    2,
    'urgente',
    'Mensalidade em atraso',
    'Juliana Prado, 2 dias de atraso',
    'Atrasado',
    cobrar(id(2)),
  ),
  pendencia(3, 'urgente', 'Aula sem professor', 'Spinning hoje, 18h30', 'Hoje', {
    rotulo: 'Escalar',
    rota: '/aulas',
  }),
  pendencia(
    4,
    'proxima',
    'Contrato vence em 3 dias',
    'Camila Duarte, plano trimestral',
    'Em breve',
    { rotulo: 'Renovar', rota: `/alunos/${id(3)}/acompanhamento` },
  ),
  pendencia(
    5,
    'proxima',
    'Ficha de treino para aprovar',
    'Gerada com IA para Paulo Reis',
    'Em breve',
    { rotulo: 'Revisar', rota: `/alunos/${id(4)}/ficha-de-treino` },
  ),
  pendencia(
    6,
    'proxima',
    'Lead aguardando retorno',
    'Marina pediu aula experimental há 26 horas',
    'Em breve',
    { rotulo: 'Responder', rota: '/crm' },
  ),
];

/** Alturas das barras de `Main.html`, em px; a maior (150 px, às 18h) vale 112 check-ins. */
const BARRAS = [
  2, 2, 2, 2, 3, 16, 64, 94, 74, 54, 59, 51, 70, 47, 40, 48, 67, 112, 150, 129, 83, 40, 13, 3,
];

const aula = (
  destaque: string,
  texto: string,
  complemento: string,
  alerta = false,
): Schemas['ItemDaListaDoDiaDto'] => ({ destaque, texto, complemento, alerta });

const hoje: Schemas['HojeNaAcademiaDto'] = {
  dia: '2026-11-19',
  unidadeNome: 'Unidade Centro',
  indicadores: [
    { chave: 'checkins', rotulo: 'Check-ins até agora', valor: 187, ordem: 1 },
    { chave: 'aulas', rotulo: 'Aulas hoje', valor: 9, ordem: 2 },
    { chave: 'aniversarios', rotulo: 'Aniversários', valor: 4, ordem: 3 },
  ],
  // As aulas são do T28; o fixture já mostra o bloco como na tela.
  listas: [
    {
      chave: 'aulas',
      titulo: 'Aulas do dia',
      ordem: 1,
      itens: [
        aula('06h30', 'CrossFit', 'Prof. Diego'),
        aula('07h30', 'Pilates', 'Profa. Lia'),
        aula('18h30', 'Spinning', 'Sem professor', true),
        aula('19h30', 'Zumba', 'Profa. Camila'),
      ],
    },
  ],
  etiquetas: [
    {
      chave: 'aniversariantes',
      titulo: 'Aniversariantes',
      ordem: 1,
      itens: ['Ana', 'Lucas', 'Marta', 'Davi'],
    },
  ],
  frequenciaPorHorario: {
    dias: 30,
    faixas: BARRAS.map((altura, hora) => ({
      hora,
      mediaPorDia: Math.round((altura * 1120) / 150) / 10,
    })),
    horarioMaisCheio: 18,
  },
};

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaSessao,
    { caminho: '/inicio/pendencias', corpo: pendencias },
    { caminho: '/inicio/hoje', corpo: hoje },
  ],
};

export default fixture;

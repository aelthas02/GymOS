import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { idDaSaude, respostasDaSessao } from './sessao.fixture';

const PEDRO = idDaSaude(1);

const resumo: Schemas['ResumoDasAvaliacoesDto'] = {
  avaliacoesNoMes: 34,
  metaMensal: 40,
  aRefazer: 19,
  comRestricao: 23,
  semAvaliacao: 8,
  periodicidadeDias: 90,
};

const linha = (
  n: number,
  alunoNome: string,
  data: string,
  pesoDecimos: number,
  gorduraDecimos: number,
  situacao: Schemas['AvaliacaoNaListaDto']['situacao'] = 'em_dia',
  venceEmDias: number | null = null,
): Schemas['AvaliacaoNaListaDto'] => ({
  id: idDaSaude(100 + n),
  alunoId: idDaSaude(n),
  alunoNome,
  data,
  pesoDecimos,
  gorduraDecimos,
  situacao,
  venceEmDias,
});

/**
 * As linhas de `SaudeAvaliacoes.html`. Bruno aparece com "Vence em 10 dias" porque a tela diz; pela
 * regra seriam 25 (docs/design/inconsistencias.md).
 */
const pagina: Schemas['PaginaDeAvaliacoesDto'] = {
  proximoCursor: null,
  itens: [
    linha(1, 'Pedro Almeida', '2026-11-12', 824, 182),
    linha(2, 'Marina Costa', '2026-11-05', 610, 248),
    linha(3, 'Paulo Reis', '2026-10-28', 783, 169),
    linha(4, 'Larissa Nunes', '2026-08-02', 587, 231, 'refazer'),
    linha(5, 'Bruno Lima', '2026-09-15', 902, 224, 'vence_em', 10),
  ],
};

const opcoes: Schemas['OpcoesDaAvaliacaoDto'] = {
  periodicidadeDias: 90,
  avisoAntesDias: 10,
  camposObrigatorios: ['peso', 'altura', 'gordura'],
  mostrarNoAppPorPadrao: true,
  metaMensal: 40,
  avaliadorPadraoId: idDaSaude(900),
};

const alunos: Schemas['PaginaDeAlunosDto'] = {
  contadores: { todos: 1, em_dia: 1, a_vencer: 0, em_atraso: 0 },
  proximoCursor: null,
  itens: [
    {
      id: PEDRO,
      nome: 'Pedro Almeida',
      plano: null,
      situacao: 'em_dia',
      estadoDoContrato: 'ativo',
      diasDeAtraso: 0,
      venceEmDias: null,
    },
  ],
};

const avaliacaoDoPedro: Schemas['AvaliacaoAbertaDto'] = {
  id: idDaSaude(101),
  alunoId: PEDRO,
  alunoNome: 'Pedro Almeida',
  avaliadorNome: 'Renata Alves',
  data: '2026-11-12',
  pesoDecimos: 824,
  alturaCm: 178,
  imcDecimos: 260,
  gorduraDecimos: 182,
  massaMagraDecimos: 674,
  cinturaDecimos: 860,
  quadrilDecimos: 980,
  bracoDecimos: 360,
  restricoes: 'Lesão leve no ombro direito',
  mostrarNoApp: true,
  situacao: 'em_dia',
  venceEmDias: null,
};

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaSessao,
    { caminho: '/saude/avaliacoes/resumo', corpo: resumo },
    { caminho: '/saude/avaliacoes', corpo: pagina },
    { caminho: '/saude/avaliacoes/opcoes', corpo: opcoes },
    { caminho: /^\/alunos\?busca=/, corpo: alunos },
    { caminho: `/saude/avaliacoes/alunos/${PEDRO}/autorizacao`, corpo: { autorizado: true } },
    { caminho: '/saude/avaliacoes/imc', metodo: 'POST', corpo: { imcDecimos: 260 } },
    { caminho: `/saude/avaliacoes/${idDaSaude(101)}`, corpo: avaliacaoDoPedro },
  ],
};

export default fixture;

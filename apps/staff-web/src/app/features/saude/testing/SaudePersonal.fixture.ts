import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { idDaSaude, respostasDaSessao } from './sessao.fixture';

const resumo: Schemas['ResumoDoPersonalDto'] = {
  sessoesNaSemana: 23,
  sessoesHoje: 6,
  pacotesAtivos: 31,
  receitaNoMesCentavos: 490000,
  mes: '2026-11-01',
  pacotesAcabando: 4,
  sessoesDoPacoteAcabando: 1,
};

const sessao = (
  n: number,
  alunoNome: string,
  professorNome: string,
  data: string,
  horario: string,
  dia: Schemas['SessaoDePersonalDto']['dia'],
  situacao: Schemas['SituacaoDaSessaoDePersonal'] = 'confirmada',
): Schemas['SessaoDePersonalDto'] => ({
  id: idDaSaude(800 + n),
  alunoId: idDaSaude(n),
  alunoNome,
  professorNome,
  situacao,
  data,
  horario,
  dia,
});

/** As linhas de "Sessões agendadas"; "Sex" é 27/11, porque 20/11 aparece como "Amanhã". */
const sessoes: Schemas['SessaoDePersonalDto'][] = [
  sessao(1, 'Pedro Almeida', 'Diego Martins', '2026-11-19', '17:00', 'hoje'),
  sessao(2, 'Marina Costa', 'Lia Fernandes', '2026-11-19', '18:00', 'hoje'),
  sessao(3, 'Paulo Reis', 'Diego Martins', '2026-11-20', '07:00', 'amanha', 'aguardando'),
  sessao(4, 'Larissa Nunes', 'Camila Rocha', '2026-11-27', '08:00', 'outro'),
];

const pacote = (
  n: number,
  alunoNome: string,
  sessoesDoPacote: number,
  restantes: number,
): Schemas['PacoteDeSessoesDto'] => ({
  id: idDaSaude(850 + n),
  alunoId: idDaSaude(n),
  alunoNome,
  sessoes: sessoesDoPacote,
  restantes,
  venceEm: '2026-12-31',
  aguardandoPagamento: false,
  valorCentavos: 64000,
  professorId: idDaSaude(900),
});

const pacotes: Schemas['PaginaDePacotesDto'] = {
  itens: [
    pacote(1, 'Pedro Almeida', 8, 2),
    pacote(2, 'Marina Costa', 4, 3),
    pacote(3, 'Paulo Reis', 8, 6),
    pacote(4, 'Larissa Nunes', 4, 1),
  ],
  proximoCursor: null,
};

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaSessao,
    { caminho: '/saude/personal/resumo', corpo: resumo },
    { caminho: '/saude/personal/sessoes', corpo: sessoes },
    { caminho: '/saude/personal/pacotes', corpo: pacotes },
  ],
};

export default fixture;

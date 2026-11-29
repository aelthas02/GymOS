import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { idDaAula, respostasDaSessao } from './sessao.fixture';

const aula = (
  n: number,
  nome: string,
  cor: Schemas['AulaDaListaDto']['cor'],
  modalidade: Schemas['AulaDaListaDto']['modalidade'],
  professorNome: string,
  dias: number[],
  vagas: number,
  ocupacao: number,
): Schemas['AulaDaListaDto'] => ({
  id: idDaAula(n),
  nome,
  cor,
  modalidade,
  professorId: `9c1b2c3d-0f6a-4d6b-9d37-6f0f7d6d000${n}`,
  professorNome,
  dias,
  horario: '06:30',
  duracaoMinutos: 50,
  vagas,
  exigirReserva: true,
  listaDeEspera: true,
  notificar: true,
  notificarMinutosAntes: 15,
  ocupacao,
});

/** Os KPIs e a tabela de `AulasCadastradas.html`. */
const painel: Schemas['AulasCadastradasDto'] = {
  kpis: {
    ativas: 6,
    coletivas: 4,
    lutas: 2,
    ocupacaoMedia: 71,
    semProfessor: 1,
    semProfessorDetalhe: 'Spinning de segunda, 18h30',
    naFila: 7,
    naFilaDetalhe: 'CrossFit e Spinning',
  },
  itens: [
    aula(1, 'CrossFit', 'laranja', 'coletiva', 'Diego', [1, 3, 4, 6], 22, 82),
    aula(2, 'Spinning', 'azul', 'coletiva', 'Lia', [1, 3, 5], 26, 78),
    aula(3, 'Zumba', 'roxo', 'coletiva', 'Camila', [1, 3, 6], 22, 64),
    aula(4, 'Pilates', 'verde', 'coletiva', 'Lia', [1, 3, 5], 14, 71),
    aula(5, 'Jiu-Jitsu', 'amarelo', 'luta', 'Marcos', [2], 20, 58),
    aula(6, 'Muay thai', 'vermelho', 'luta', 'Marcos', [4], 18, 50),
  ],
};

const fixture: FixtureDeTela = {
  respostas: [...respostasDaSessao, { caminho: '/aulas', corpo: painel }],
};

export default fixture;

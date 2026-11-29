import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaRecepcao } from './sessao.fixture';

const id = (n: number): string => `5f0b5a52-0f6a-4d6b-9d37-6f0f7d6d${String(n).padStart(4, '0')}`;

const chegada = (
  n: number,
  nome: string,
  planoNome: string,
  hora: string,
  negado = false,
): Schemas['MensagemDeAcessoAoVivoDto'] => ({
  tipo: 'acesso',
  acessoId: id(100 + n),
  alunoId: id(n),
  nome,
  planoNome,
  unidadeId: id(900),
  dispositivoId: null,
  metodo: 'facial',
  direcao: 'entrada',
  resultado: negado ? 'negado' : 'liberado',
  motivo: negado ? 'mensalidade_em_atraso' : null,
  motivoTexto: negado ? 'Mensalidade em atraso' : null,
  registradoEm: `2026-11-19T${hora}:00-03:00`,
});

const recentes: Schemas['PaginaDeAcessosRecentesDto'] = {
  itens: [
    chegada(5, 'Pedro Almeida', 'Anual', '09:12'),
    chegada(6, 'Marina Costa', 'Semestral', '09:08'),
    chegada(1, 'Rafael Souza', 'Mensal', '09:02', true),
  ],
  proximoCursor: null,
};

const cobrancas: Schemas['CobrancaDeHojeDto'][] = [
  { alunoId: id(1), nome: 'Rafael Souza', situacao: 'em_atraso', dias: 6 },
  { alunoId: id(2), nome: 'Juliana Prado', situacao: 'em_atraso', dias: 2 },
  { alunoId: id(3), nome: 'Camila Duarte', situacao: 'a_vencer', dias: 3 },
];

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaRecepcao,
    { caminho: '/acesso/recentes?limite=50', corpo: recentes },
    { caminho: '/recepcao/cobrancas-de-hoje', corpo: cobrancas },
  ],
};

export default fixture;

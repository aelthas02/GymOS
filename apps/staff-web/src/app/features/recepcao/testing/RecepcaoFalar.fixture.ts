import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaRecepcao } from './sessao.fixture';

const id = (n: number): string => `5f0b5a52-0f6a-4d6b-9d37-6f0f7d6d${String(n).padStart(4, '0')}`;

export const RAFAEL = id(1);

const conversa = (
  n: number,
  nome: string,
  situacao: Schemas['ConversaDto']['situacao'],
  previa: string,
): Schemas['ConversaDto'] => ({ alunoId: id(n), nome, situacao, previa });

export const conversas: Schemas['PaginaDeConversasDto'] = {
  itens: [
    conversa(1, 'Rafael Souza', 'em_atraso', 'Oi, vou pagar hoje à tarde.'),
    conversa(2, 'Juliana Prado', 'em_atraso', 'Cobrança enviada ontem'),
    conversa(3, 'Camila Duarte', 'a_vencer', 'Lembrete de vencimento enviado'),
    conversa(7, 'Bruno Lima', 'em_atraso', 'Sem resposta há 3 dias'),
    conversa(8, 'Letícia Ramos', 'a_vencer', 'Aula experimental concluída'),
  ],
  contadores: { em_atraso: 12, a_vencer: 11, sem_treinar: 9 },
  proximoCursor: null,
};

const mensagem = (
  n: number,
  direcao: Schemas['MensagemDaConversaDto']['direcao'],
  hora: string,
  texto: string,
): Schemas['MensagemDaConversaDto'] => ({
  id: id(200 + n),
  direcao,
  texto,
  estado: direcao === 'enviada' ? 'entregue' : 'recebida',
  canal: 'whatsapp',
  criadaEm: `2026-11-19T${hora}:00-03:00`,
});

export const conversaDoRafael: Schemas['DetalheDaConversaDto'] = {
  aluno: { id: RAFAEL, nome: 'Rafael Souza', telefone: '11999990000', planoNome: 'Mensal' },
  situacao: 'em_atraso',
  diasDeAtraso: 6,
  mensagens: [
    mensagem(
      1,
      'enviada',
      '09:10',
      'Olá, Rafael! Sua mensalidade do plano Mensal venceu em 13/11. Pague pelo app ou pelo PIX: pay.ritmo/rs4k',
    ),
    mensagem(2, 'recebida', '09:42', 'Oi, vou pagar hoje à tarde.'),
    mensagem(3, 'enviada', '09:45', 'Combinado! Qualquer dúvida estamos por aqui. Obrigado!'),
  ],
  resumo: {
    valorCentavos: 11900,
    vencimento: '2026-11-13',
    emAbertoCentavos: 11900,
    ultimaPresenca: '2026-11-12',
  },
  avisoDeEncerramento: { encerraEmDias: 1, toleranciaDias: 7 },
  parcela: { id: id(300), saldoCentavos: 11900, vencimento: '2026-11-13' },
};

const fixture: FixtureDeTela = {
  relogio: '2026-11-19T09:50:00-03:00',
  respostas: [
    ...respostasDaRecepcao,
    { caminho: '/recepcao/conversas?filtro=todos&limite=30', corpo: conversas },
    { caminho: `/recepcao/conversas/${RAFAEL}`, corpo: conversaDoRafael },
  ],
};

export default fixture;

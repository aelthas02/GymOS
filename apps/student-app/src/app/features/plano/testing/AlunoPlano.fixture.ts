import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { ID_DO_ALUNO, respostasDaSessao } from '../../../core/testing/sessao.fixture';

export const contratoDoPedro: Schemas['MeuContratoDto'] = {
  alunoId: ID_DO_ALUNO,
  situacaoDeVencimento: 'em_dia',
  avaliacao: null,
  contrato: {
    id: '1b2c3d4e-0000-4000-8000-000000000001',
    alunoId: ID_DO_ALUNO,
    planoId: '1b2c3d4e-0000-4000-8000-000000000002',
    planoNome: 'Mensal',
    estado: 'ativo',
    inicio: '2026-11-15',
    fim: '2026-12-14',
    vigenteAte: '2026-12-15T02:59:59.000Z',
    valorTotalCentavos: 11900,
    parcelas: 1,
    vencimentoEmAtraso: null,
    proximoVencimento: null,
    encerradoEm: null,
    motivoDoEncerramento: null,
    trancadoDesde: null,
    trancadoAte: null,
  },
  nome: 'Pedro Almeida',
  alunoDesde: '2025-03-10',
  plano: {
    nome: 'Mensal',
    modalidades: ['Musculação', 'Aulas coletivas'],
    valorDaParcelaCentavos: 11900,
  },
  diasParaOFim: 25,
  avisarRenovacao: true,
  podeTrancar: true,
  trancamentoMaximoDias: 90,
};

const pagamento = (
  numero: number,
  forma: string,
  confirmadoEm: string,
): Schemas['PagamentoDto'] => ({
  id: `2b2c3d4e-0000-4000-8000-00000000000${numero}`,
  parcelaId: null,
  cobrancaId: null,
  valorCentavos: 11900,
  taxaCentavos: 0,
  estornadoCentavos: 0,
  forma,
  canal: 'provedor',
  origem: 'plano',
  setor: 'academia',
  situacao: 'confirmado',
  emDuplicidade: false,
  confirmadoEm,
});

/** Fixture de `/plano` (`AlunoPlano.html`). */
export default {
  respostas: [
    ...respostasDaSessao(),
    { caminho: '/app/contrato', corpo: contratoDoPedro },
    { caminho: '/app/cobranca/parcelas', corpo: [] },
    {
      caminho: '/app/cobranca/pagamentos',
      corpo: [
        pagamento(1, 'pix', '2026-11-13T12:00:00.000Z'),
        pagamento(2, 'pix', '2026-10-13T12:00:00.000Z'),
        pagamento(3, 'cartao', '2026-09-13T12:00:00.000Z'),
      ],
    },
    {
      caminho: '/app/cobranca/forma-de-pagamento',
      corpo: {
        atual: { forma: 'cartao', finalDoCartao: '4242', atualizadoEm: '2026-09-01T12:00:00.000Z' },
      },
    },
  ],
} satisfies FixtureDeTela;

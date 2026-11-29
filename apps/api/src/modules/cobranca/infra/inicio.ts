import { Injectable } from '@nestjs/common';
import { centavos, formatarBrl } from '@gymos/shared-money';
import type { PendenciaDoInicio, ProvedorDePendencias } from '../../platform/application/inicio';
import { dataCivilEm, FUSO_PADRAO } from '../../platform/domain/relogio';
import { Parcelas, type Pendencia } from '../application/parcelas';

type EmAtraso = Extract<Pendencia, { tipo: 'mensalidade_em_atraso' }>;

const dias = (quantos: number): string => `${quantos} ${quantos === 1 ? 'dia' : 'dias'}`;

const doAluno = (rota: string, alunoId: string, rotulo: string) => ({
  rotulo,
  rota,
  parametros: { aluno: alunoId },
});

/** "Mensalidade em atraso" (uma por aluno) e "Pagamento em duplicidade" no Início (T19 → T18). */
@Injectable()
export class PendenciasDaCobrancaNoInicio implements ProvedorDePendencias {
  readonly nome = 'cobranca.pendencias';
  readonly permissoes = ['financeiro:ver'] as const;

  constructor(private readonly parcelas: Parcelas) {}

  async pendencias(): Promise<PendenciaDoInicio[]> {
    const todas = await this.parcelas.pendencias();
    const atrasos = new Map<string, EmAtraso>();
    for (const item of todas) {
      if (item.tipo !== 'mensalidade_em_atraso') {
        continue;
      }
      // Com várias parcelas vencidas, vale a mais antiga: é o atraso do aluno.
      const atual = atrasos.get(item.alunoId);
      if (!atual || item.diasDeAtraso > atual.diasDeAtraso) {
        atrasos.set(item.alunoId, item);
      }
    }
    return [
      ...[...atrasos.values()].map((item): PendenciaDoInicio => ({
        id: `mensalidade_em_atraso:${item.alunoId}`,
        tipo: 'mensalidade_em_atraso',
        prioridade: 'urgente',
        data: item.vencimento,
        titulo: item.titulo,
        detalhe: `${item.alunoNome}, ${dias(item.diasDeAtraso)} de atraso`,
        badge: 'Atrasado',
        acao: doAluno('/recepcao/falar', item.alunoId, 'Cobrar'),
      })),
      ...todas.flatMap((item): PendenciaDoInicio[] =>
        item.tipo === 'pagamento_em_duplicidade'
          ? [
              {
                id: `pagamento_em_duplicidade:${item.pagamentoId}`,
                tipo: 'pagamento_em_duplicidade',
                prioridade: 'urgente',
                data: dataCivilEm(item.confirmadoEm, FUSO_PADRAO),
                titulo: item.titulo,
                detalhe: `${item.alunoNome}, ${formatarBrl(centavos(item.valorCentavos))} a estornar`,
                badge: 'Estornar',
                acao: {
                  rotulo: 'Ver aluno',
                  rota: `/alunos/${item.alunoId}/acompanhamento`,
                },
              },
            ]
          : [],
      ),
    ];
  }
}

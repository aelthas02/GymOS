import { Injectable } from '@nestjs/common';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import type { PendenciaDoInicio, ProvedorDePendencias } from '../../platform/application/inicio';
import { RepositorioDeFichas } from '../application/portas';

/**
 * "Ficha de treino para aprovar" no Início (T25 → T18). Lê só os resumos: as restrições do aluno
 * (dado de saúde) não são reveladas para montar a lista.
 */
@Injectable()
export class FichasParaAprovarNoInicio implements ProvedorDePendencias {
  readonly nome = 'treinos.fichas-para-aprovar';
  readonly permissoes = ['treinos:ver'] as const;

  constructor(
    private readonly fichas: RepositorioDeFichas,
    private readonly alunos: RepositorioDeAlunos,
  ) {}

  async pendencias(): Promise<PendenciaDoInicio[]> {
    const aguardando = await this.fichas.aguardandoAprovacao();
    const nomes = await this.alunos.resumos([...new Set(aguardando.map((ficha) => ficha.alunoId))]);
    return aguardando.map((ficha) => {
      const nome = nomes.get(ficha.alunoId)?.nome ?? 'Aluno removido';
      return {
        id: `ficha_para_aprovar:${ficha.id}`,
        tipo: 'ficha_para_aprovar',
        prioridade: 'proxima',
        data: ficha.atualizadaEm.toISOString(),
        titulo: 'Ficha de treino para aprovar',
        detalhe: ficha.origem === 'ia' ? `Gerada com IA para ${nome}` : `Ficha de ${nome}`,
        badge: 'Em breve',
        acao: { rotulo: 'Revisar', rota: `/alunos/${ficha.alunoId}/ficha-de-treino` },
      };
    });
  }
}

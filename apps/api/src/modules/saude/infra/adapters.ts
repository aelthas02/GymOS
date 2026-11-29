import { Injectable } from '@nestjs/common';
import type { FonteDeVinculos } from '../../funcionarios/application/portas';
import type { ProvedorDeDadosDoTitular } from '../../platform/application/direitos-do-titular';
import { LembretesDeAvaliacao } from '../application/lembretes';
import { type Avaliacao, RepositorioDeAvaliacoes } from '../application/portas';

/** Quem avaliou alguém não pode ser excluído da equipe: só inativado. */
@Injectable()
export class VinculoComAvaliacoes implements FonteDeVinculos {
  readonly nome = 'saude.avaliacoes';

  constructor(private readonly avaliacoes: RepositorioDeAvaliacoes) {}

  async descrever(funcionarioId: string): Promise<string | null> {
    const total = await this.avaliacoes.contarDoAvaliador(funcionarioId);
    if (total === 0) {
      return null;
    }
    return `avaliador de ${total} ${total === 1 ? 'avaliação física' : 'avaliações físicas'}`;
  }
}

/**
 * LGPD (T13c): exporta as avaliações do aluno (reveladas, com log de acesso, mesmo depois de a
 * autorização ser retirada: é o direito de acesso do titular). Sem guarda legal: a exclusão apaga
 * tudo e cancela o lembrete.
 */
@Injectable()
export class DadosDoTitularDasAvaliacoes implements ProvedorDeDadosDoTitular {
  readonly dominio = 'avaliacoes-fisicas';

  constructor(
    private readonly avaliacoes: RepositorioDeAvaliacoes,
    private readonly lembretes: LembretesDeAvaliacao,
  ) {}

  async exportar(alunoId: string): Promise<unknown> {
    const abertas: Avaliacao[] = [];
    // Em sequência: a transação do tenant tem uma conexão só.
    for (const { id } of await this.avaliacoes.resumosDoAluno(alunoId)) {
      const avaliacao = await this.avaliacoes.abrir(id, 'sistema:saude.exportar');
      if (avaliacao) {
        abertas.push(avaliacao);
      }
    }
    return { avaliacoes: abertas };
  }

  async excluirOuAnonimizar(alunoId: string): Promise<{ registros: number }> {
    await this.lembretes.cancelar(alunoId);
    return { registros: await this.avaliacoes.excluirDoAluno(alunoId) };
  }
}

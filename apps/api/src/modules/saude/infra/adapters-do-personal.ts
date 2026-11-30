import { Injectable } from '@nestjs/common';
import { Pagamentos } from '../../cobranca/application/pagamentos';
import type { FonteDeVinculos } from '../../funcionarios/application/portas';
import type { ProvedorDeDadosDoTitular } from '../../platform/application/direitos-do-titular';
import { LembretesDeSessao } from '../application/lembretes-de-sessao';
import { RepositorioDePacotes, RepositorioDeSessoes } from '../application/portas-do-personal';

/** Quem deu sessões ou vendeu pacotes não pode ser excluído da equipe: só inativado. */
@Injectable()
export class VinculoComPersonal implements FonteDeVinculos {
  readonly nome = 'saude.personal';

  constructor(
    private readonly sessoes: RepositorioDeSessoes,
    private readonly pacotes: RepositorioDePacotes,
  ) {}

  async descrever(funcionarioId: string): Promise<string | null> {
    const sessoes = await this.sessoes.contarDoProfessor(funcionarioId);
    const pacotes = await this.pacotes.contarDoProfessor(funcionarioId);
    if (sessoes + pacotes === 0) {
      return null;
    }
    return `personal de ${sessoes} ${sessoes === 1 ? 'sessão' : 'sessões'} e ${pacotes} ${pacotes === 1 ? 'pacote' : 'pacotes'}`;
  }
}

/**
 * LGPD (T13c): exporta os pacotes e as sessões do aluno. Sem guarda legal aqui: a exclusão apaga
 * tudo, cancela os lembretes e a cobrança ainda pendente. O pagamento é da Cobrança, que tem a
 * própria retenção.
 */
@Injectable()
export class DadosDoTitularDoPersonal implements ProvedorDeDadosDoTitular {
  readonly dominio = 'personal';

  constructor(
    private readonly sessoes: RepositorioDeSessoes,
    private readonly pacotes: RepositorioDePacotes,
    private readonly lembretes: LembretesDeSessao,
    private readonly pagamentos: Pagamentos,
  ) {}

  async exportar(alunoId: string): Promise<unknown> {
    return {
      pacotes: await this.pacotes.doAluno(alunoId),
      sessoes: await this.sessoes.doAluno(alunoId),
    };
  }

  async excluirOuAnonimizar(alunoId: string): Promise<{ registros: number }> {
    // Em sequência: a transação do tenant tem uma conexão só.
    for (const sessao of await this.sessoes.doAluno(alunoId)) {
      await this.lembretes.cancelar(sessao.id);
    }
    for (const pacote of await this.pacotes.doAluno(alunoId)) {
      if (pacote.situacao === 'aguardando_pagamento' && pacote.cobrancaId) {
        await this.pagamentos.cancelarCobranca(pacote.cobrancaId);
      }
    }
    return {
      registros:
        (await this.sessoes.excluirDoAluno(alunoId)) + (await this.pacotes.excluirDoAluno(alunoId)),
    };
  }
}

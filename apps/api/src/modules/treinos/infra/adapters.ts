import { Injectable } from '@nestjs/common';
import { RepositorioDeAcessos } from '../../acesso/application/portas';
import type { ProvedorDeDadosDoTitular } from '../../platform/application/direitos-do-titular';
import { type DataCivil, dataCivilEm, FUSO_PADRAO } from '../../platform/domain/relogio';
import {
  EntradasDoAluno,
  RepositorioDeCargas,
  RepositorioDeExecucoes,
  RepositorioDeFichas,
} from '../application/portas';

@Injectable()
export class EntradasDoAlunoDoAcesso extends EntradasDoAluno {
  constructor(private readonly acessos: RepositorioDeAcessos) {
    super();
  }

  async diasComEntrada(alunoId: string): Promise<DataCivil[]> {
    return (await this.acessos.doAluno(alunoId))
      .filter((acesso) => acesso.direcao === 'entrada' && acesso.resultado === 'liberado')
      .map((acesso) => dataCivilEm(acesso.registradoEm, FUSO_PADRAO));
  }
}

/**
 * LGPD (T13c): exporta as fichas (restrições reveladas, com log de acesso) e as execuções do aluno.
 * Sem guarda legal: a exclusão apaga tudo.
 */
@Injectable()
export class DadosDoTitularDosTreinos implements ProvedorDeDadosDoTitular {
  readonly dominio = 'treinos';

  constructor(
    private readonly fichas: RepositorioDeFichas,
    private readonly execucoes: RepositorioDeExecucoes,
    private readonly cargas: RepositorioDeCargas,
  ) {}

  async exportar(alunoId: string): Promise<unknown> {
    const [fichas, execucoes, cargas] = await Promise.all([
      this.fichas.doAluno(alunoId, 'sistema:treinos.exportar'),
      this.execucoes.doAluno(alunoId),
      this.cargas.doAluno(alunoId),
    ]);
    return { fichas, execucoes, cargas };
  }

  async excluirOuAnonimizar(alunoId: string): Promise<{ registros: number }> {
    const fichas = await this.fichas.excluirDoAluno(alunoId);
    const execucoes = await this.execucoes.excluirDoAluno(alunoId);
    const cargas = await this.cargas.excluirDoAluno(alunoId);
    return { registros: fichas + execucoes + cargas };
  }
}

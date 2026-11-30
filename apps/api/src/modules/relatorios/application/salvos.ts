import { Injectable } from '@nestjs/common';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { Relogio } from '../../platform/domain/relogio';
import { CHAVES_DE_TIPO } from '../domain/catalogo';
import { RelatorioInvalidoError, RelatorioNaoEncontradoError } from './erros';
import { type FiltrosSalvos, type RelatorioSalvo, RepositorioDeRelatoriosSalvos } from './portas';
import { Relatorios } from './relatorios';

export const LIMITE_DO_NOME = 60;

/** "Salvar relatório": os filtros com um nome, só de quem salvou. */
@Injectable()
export class RelatoriosSalvos {
  constructor(
    private readonly salvos: RepositorioDeRelatoriosSalvos,
    private readonly relatorios: Relatorios,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  listar(usuarioId: string): Promise<RelatorioSalvo[]> {
    return this.salvos.doUsuario(usuarioId);
  }

  async salvar(executor: Executor, nome: string, filtros: FiltrosSalvos): Promise<RelatorioSalvo> {
    const limpo = nome.trim();
    if (limpo === '' || limpo.length > LIMITE_DO_NOME) {
      throw new RelatorioInvalidoError(`O nome deve ter de 1 a ${LIMITE_DO_NOME} caracteres.`);
    }
    if (!CHAVES_DE_TIPO.includes(filtros.tipo)) {
      throw new RelatorioInvalidoError('Tipo de relatório inválido.');
    }
    const salvo = await this.salvos.salvar(
      executor.usuarioId,
      limpo,
      { tipo: filtros.tipo, ...this.relatorios.validar(filtros) },
      this.relogio.agora(),
    );
    await this.atividade.registrar(executor, { acao: 'salvou-relatorio', detalhe: salvo.nome });
    return salvo;
  }

  async excluir(executor: Executor, id: string): Promise<void> {
    const excluido = await this.salvos.excluir(executor.usuarioId, id);
    if (!excluido) {
      throw new RelatorioNaoEncontradoError();
    }
    await this.atividade.registrar(executor, {
      acao: 'excluiu-relatorio-salvo',
      detalhe: excluido.nome,
    });
  }
}

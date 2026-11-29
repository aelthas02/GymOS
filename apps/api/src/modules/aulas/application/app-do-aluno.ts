import { Injectable } from '@nestjs/common';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { type ModalidadeDeAula, planoIncluiAula } from '../domain/aula';
import { dentroDaAntecedencia } from '../domain/reserva';
import { AgendaDasAulas, type ItemDaAgenda } from './agenda';
import { NaoEncontradoError } from './erros';
import {
  AlunosDasAulas,
  RepositorioDeAulas,
  RepositorioDeConfiguracaoDeAulas,
  RepositorioDePenalidades,
  RepositorioDeReservas,
  type ReservaComOcorrencia,
} from './portas';
import { type MinhaReserva, posicaoNaFila } from './reservas';

export interface AulaParaOAluno {
  item: ItemDaAgenda;
  incluidaNoPlano: boolean;
  reservaAberta: boolean;
  minhaReserva: MinhaReserva | null;
}

/** Leituras do app do aluno (T34): as aulas do dia e as reservas dele. */
@Injectable()
export class AulasDoAluno {
  constructor(
    private readonly aulas: RepositorioDeAulas,
    private readonly reservas: RepositorioDeReservas,
    private readonly penalidades: RepositorioDePenalidades,
    private readonly configuracoes: RepositorioDeConfiguracaoDeAulas,
    private readonly alunos: AlunosDasAulas,
    private readonly agenda: AgendaDasAulas,
    private readonly relogio: Relogio,
  ) {}

  async doDia(alunoId: string, dia?: DataCivil, modalidade?: ModalidadeDeAula) {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const data = dia ?? hoje;
    const agora = this.relogio.agora();
    const aluno = await this.alunos.contexto(alunoId);
    if (!aluno) {
      throw new NaoEncontradoError('Aluno');
    }
    const config = await this.configuracoes.obter();
    const bloqueio = await this.penalidades.vigenteDoAluno(alunoId, agora);
    const itens = (await this.agenda.entre(data, data)).filter(
      (item) => !modalidade || item.aula.modalidade === modalidade,
    );
    const aulas: AulaParaOAluno[] = itens.map((item) => {
      const minha = item.reservas.find(
        (reserva) => reserva.alunoId === alunoId && reserva.situacao !== 'cancelada',
      );
      const incluidaNoPlano =
        aluno.podeFrequentar && planoIncluiAula(aluno.modalidadesDoPlano, item.aula);
      return {
        item,
        incluidaNoPlano,
        reservaAberta:
          config.reservaPeloApp &&
          item.inicio.getTime() > agora.getTime() &&
          dentroDaAntecedencia(hoje, data, config),
        minhaReserva: minha
          ? {
              id: minha.id,
              situacao: minha.situacao,
              posicaoNaFila: posicaoNaFila(item.reservas, minha.id),
              confirmarAte: minha.confirmarAte,
            }
          : null,
      };
    });
    return { data, bloqueadoAte: bloqueio?.ate ?? null, aulas };
  }

  /** Reservas, filas e vagas chamadas das aulas que ainda vão acontecer, da mais próxima. */
  async minhasReservas(alunoId: string) {
    const agora = this.relogio.agora().getTime();
    const nomes = new Map((await this.aulas.todas()).map((aula) => [aula.id, aula]));
    const futuras = (await this.reservas.doAluno(alunoId))
      .filter(
        (reserva) =>
          reserva.ocorrencia.inicio.getTime() > agora &&
          ['reservada', 'na_fila', 'aguardando_confirmacao'].includes(reserva.situacao),
      )
      .sort((a, b) => a.ocorrencia.inicio.getTime() - b.ocorrencia.inicio.getTime());
    const resultado: Array<{
      reserva: ReservaComOcorrencia;
      nome: string;
      posicaoNaFila: number | null;
    }> = [];
    for (const reserva of futuras) {
      resultado.push({
        reserva,
        nome: nomes.get(reserva.ocorrencia.aulaId)?.nome ?? 'Aula',
        posicaoNaFila:
          reserva.situacao === 'na_fila'
            ? posicaoNaFila(await this.reservas.daOcorrencia(reserva.ocorrenciaId), reserva.id)
            : null,
      });
    }
    return resultado;
  }
}

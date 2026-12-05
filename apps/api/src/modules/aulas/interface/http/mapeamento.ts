import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import { ehDataCivil } from '../../../alunos/domain/datas';
import type { DataCivil } from '../../../platform/domain/relogio';
import type { ItemDaAgenda } from '../../application/agenda';
import type { MinhaReserva } from '../../application/reservas';
import type { Aula } from '../../domain/aula';
import type { AulaDoDiaDto, AulaDto, MinhaReservaDto } from './dto';

/** `:data` da rota como dia do calendário (`AAAA-MM-DD`). */
@Injectable()
export class DiaDaRota implements PipeTransform<string, DataCivil> {
  transform(valor: string): DataCivil {
    if (!ehDataCivil(valor)) {
      throw new BadRequestException('Informe o dia no formato AAAA-MM-DD.');
    }
    return valor;
  }
}

export const aulaDto = (aula: Aula): AulaDto => ({
  id: aula.id,
  nome: aula.nome,
  modalidade: aula.modalidade,
  professorId: aula.professorId,
  dias: aula.dias,
  horario: aula.horario,
  duracaoMinutos: aula.duracaoMinutos,
  vagas: aula.vagas,
  exigirReserva: aula.exigirReserva,
  listaDeEspera: aula.listaDeEspera,
  notificar: aula.notificar,
  notificarMinutosAntes: aula.notificarMinutosAntes,
  cor: aula.cor,
});

export const aulaDoDiaDto = (item: ItemDaAgenda): AulaDoDiaDto => ({
  aulaId: item.aula.id,
  data: item.data,
  horario: item.horario,
  nome: item.aula.nome,
  cor: item.aula.cor,
  professorNome: item.professor?.nome ?? null,
  ocupadas: item.ocupadas,
  vagas: item.aula.vagas,
});

export const minhaReservaDto = (reserva: MinhaReserva): MinhaReservaDto => ({
  id: reserva.id,
  situacao: reserva.situacao,
  posicaoNaFila: reserva.posicaoNaFila,
  confirmarAte: reserva.confirmarAte?.toISOString() ?? null,
  posto: reserva.posto ?? null,
});

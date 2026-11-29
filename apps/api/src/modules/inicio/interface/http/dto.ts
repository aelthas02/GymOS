import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PRIORIDADES_DA_PENDENCIA,
  type PrioridadeDaPendencia,
} from '../../../platform/application/inicio';

export class AcaoDaPendenciaDto {
  @ApiProperty({ example: 'Cobrar' }) rotulo!: string;
  @ApiProperty({ example: '/recepcao/falar', description: 'Caminho do painel.' }) rota!: string;
  @ApiPropertyOptional({ type: Object, additionalProperties: { type: 'string' } })
  parametros?: Record<string, string>;
}

export class PendenciaDoInicioDto {
  @ApiProperty({ example: 'mensalidade_em_atraso:5f0b5a52' }) id!: string;
  @ApiProperty({ example: 'mensalidade_em_atraso' }) tipo!: string;
  @ApiProperty({ enum: PRIORIDADES_DA_PENDENCIA }) prioridade!: PrioridadeDaPendencia;
  @ApiProperty({ example: '2026-11-13', description: 'Dia ou instante ISO.' }) data!: string;
  @ApiProperty({ example: 'Mensalidade em atraso' }) titulo!: string;
  @ApiProperty({ example: 'Rafael Souza, 6 dias de atraso' }) detalhe!: string;
  @ApiProperty({ example: 'Atrasado' }) badge!: string;
  @ApiProperty({ type: AcaoDaPendenciaDto }) acao!: AcaoDaPendenciaDto;
}

export class IndicadorDoDiaDto {
  @ApiProperty({ example: 'checkins' }) chave!: string;
  @ApiProperty({ example: 'Check-ins até agora' }) rotulo!: string;
  @ApiProperty({ example: 187 }) valor!: number;
  @ApiProperty({ example: 1 }) ordem!: number;
}

export class ItemDaListaDoDiaDto {
  @ApiProperty({ example: '06h30' }) destaque!: string;
  @ApiProperty({ example: 'CrossFit' }) texto!: string;
  @ApiProperty({ example: 'Prof. Diego' }) complemento!: string;
  @ApiProperty() alerta!: boolean;
}

export class ListaDoDiaDto {
  @ApiProperty({ example: 'aulas' }) chave!: string;
  @ApiProperty({ example: 'Aulas do dia' }) titulo!: string;
  @ApiProperty({ example: 1 }) ordem!: number;
  @ApiProperty({ type: [ItemDaListaDoDiaDto] }) itens!: ItemDaListaDoDiaDto[];
}

export class EtiquetasDoDiaDto {
  @ApiProperty({ example: 'aniversariantes' }) chave!: string;
  @ApiProperty({ example: 'Aniversariantes' }) titulo!: string;
  @ApiProperty({ example: 1 }) ordem!: number;
  @ApiProperty({ type: [String] }) itens!: string[];
}

export class FaixaDoInicioDto {
  @ApiProperty({ minimum: 0, maximum: 23 }) hora!: number;
  @ApiProperty({ example: 112 }) mediaPorDia!: number;
}

export class FrequenciaDoInicioDto {
  @ApiProperty({ example: 30 }) dias!: number;
  @ApiProperty({ type: [FaixaDoInicioDto] }) faixas!: FaixaDoInicioDto[];
  @ApiProperty({ type: Number, nullable: true, example: 18 }) horarioMaisCheio!: number | null;
}

export class HojeNaAcademiaDto {
  @ApiProperty({ example: '2026-11-19', format: 'date' }) dia!: string;
  @ApiProperty({ type: String, nullable: true, example: 'Unidade Centro' })
  unidadeNome!: string | null;
  @ApiProperty({ type: [IndicadorDoDiaDto] }) indicadores!: IndicadorDoDiaDto[];
  @ApiProperty({ type: [ListaDoDiaDto] }) listas!: ListaDoDiaDto[];
  @ApiProperty({ type: [EtiquetasDoDiaDto] }) etiquetas!: EtiquetasDoDiaDto[];
  @ApiProperty({
    type: FrequenciaDoInicioDto,
    nullable: true,
    description: 'Nulo sem provedor ativo: o gráfico não aparece.',
  })
  frequenciaPorHorario!: FrequenciaDoInicioDto | null;
}

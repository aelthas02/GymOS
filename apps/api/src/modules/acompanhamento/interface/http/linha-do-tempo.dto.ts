import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import {
  TIPOS_DE_EVENTO,
  type TipoDeEvento,
  TONS_DO_EVENTO,
  type TomDoEvento,
} from '../../application/linha-do-tempo';

/** `pagamento,acesso`: tipos conhecidos, separados por vírgula. */
const LISTA_DE_TIPOS = new RegExp(
  `^(${TIPOS_DE_EVENTO.join('|')})(,(${TIPOS_DE_EVENTO.join('|')}))*$`,
);

export class ConsultaDaLinhaDoTempoDto {
  @ApiPropertyOptional({
    description: `Tipos separados por vírgula (${TIPOS_DE_EVENTO.join(', ')}). Vazio: todos.`,
    example: 'pagamento,contrato',
  })
  @IsOptional()
  @IsString()
  @Matches(LISTA_DE_TIPOS, { message: 'Tipo de evento inválido.' })
  tipos?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limite?: number;
}

export class EventoDaLinhaDoTempoDto {
  @ApiProperty({ example: 'pagamento:3f1c…' })
  id!: string;

  @ApiProperty({ enum: TIPOS_DE_EVENTO })
  tipo!: TipoDeEvento;

  @ApiProperty({ format: 'date-time' })
  quando!: string;

  @ApiProperty({ description: 'Só o dia vale (contrato, avaliação): sem hora.' })
  diaInteiro!: boolean;

  @ApiProperty({ example: 'Pagamento de R$ 129,90 confirmado' })
  titulo!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Pix online' })
  detalhe!: string | null;

  @ApiProperty({ enum: TONS_DO_EVENTO })
  tom!: TomDoEvento;
}

export class LinhaDoTempoDto {
  @ApiProperty({ type: [EventoDaLinhaDoTempoDto] })
  itens!: EventoDaLinhaDoTempoDto[];

  @ApiProperty({ description: 'Total de eventos com o filtro aplicado.' })
  total!: number;

  @ApiProperty()
  pagina!: number;

  @ApiProperty()
  limite!: number;

  @ApiProperty({
    enum: TIPOS_DE_EVENTO,
    isArray: true,
    description: 'Tipos que quem pede pode ver (avaliação só com `saude:avaliacoes:ver`).',
  })
  tipos!: TipoDeEvento[];
}

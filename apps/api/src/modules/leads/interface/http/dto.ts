import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  type Lead,
  type OrigemDoLead,
  ORIGENS_DO_LEAD,
  ROTULO_DA_ORIGEM,
  ROTULO_DA_SITUACAO_DO_LEAD,
  type SituacaoDoLead,
  SITUACOES_DO_LEAD,
} from '../../domain/lead';

export class ConsultaDeLeadsDto {
  @ApiPropertyOptional({ enum: SITUACOES_DO_LEAD })
  @IsOptional()
  @IsIn(SITUACOES_DO_LEAD)
  situacao?: SituacaoDoLead;

  @ApiPropertyOptional({ description: 'Parte do nome ou o telefone completo.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  busca?: string;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}

export class NovoLeadDto {
  @ApiProperty({ example: 'Marina Alves', maxLength: 120 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nome!: string;

  @ApiProperty({ example: '(11) 98765-4321' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  telefone!: string;

  @ApiProperty({ enum: ORIGENS_DO_LEAD })
  @IsIn(ORIGENS_DO_LEAD)
  origem!: OrigemDoLead;

  @ApiPropertyOptional({ example: 'Aula experimental', maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  interesse?: string;
}

export class RespostaAoLeadDto {
  @ApiPropertyOptional({
    maxLength: 500,
    description: 'Texto enviado pelo WhatsApp. Sem texto, só marca o lead como respondido.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  mensagem?: string;
}

export class LeadDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String })
  nome!: string;

  @ApiProperty({ type: String, description: 'Só dígitos.' })
  telefone!: string;

  @ApiProperty({ enum: ORIGENS_DO_LEAD })
  origem!: OrigemDoLead;

  @ApiProperty({ type: String })
  origemRotulo!: string;

  @ApiProperty({ type: String, nullable: true })
  interesse!: string | null;

  @ApiProperty({ enum: SITUACOES_DO_LEAD })
  situacao!: SituacaoDoLead;

  @ApiProperty({ type: String })
  situacaoRotulo!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  criadoEm!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  respondidoEm!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  convertidoEm!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  perdidoEm!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  alunoId!: string | null;
}

export class PaginaDeLeadsDto {
  @ApiProperty({ type: [LeadDto] })
  itens!: LeadDto[];

  @ApiProperty({ type: String, nullable: true })
  proximoCursor!: string | null;
}

export const leadParaDto = (lead: Lead): LeadDto => ({
  ...lead,
  origemRotulo: ROTULO_DA_ORIGEM[lead.origem],
  situacaoRotulo: ROTULO_DA_SITUACAO_DO_LEAD[lead.situacao],
  criadoEm: lead.criadoEm.toISOString(),
  respondidoEm: lead.respondidoEm?.toISOString() ?? null,
  convertidoEm: lead.convertidoEm?.toISOString() ?? null,
  perdidoEm: lead.perdidoEm?.toISOString() ?? null,
});

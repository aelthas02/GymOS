import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import {
  FILTROS_DE_CONVERSA,
  type FiltroDeConversa,
  SITUACOES_NO_ATENDIMENTO,
  type SituacaoNoAtendimento,
} from '../../domain/atendimento';

export class CobrancaDeHojeDto {
  @ApiProperty({ format: 'uuid' }) alunoId!: string;
  @ApiProperty({ example: 'Rafael Souza' }) nome!: string;
  @ApiProperty({ enum: ['em_atraso', 'a_vencer'] }) situacao!: 'em_atraso' | 'a_vencer';
  @ApiProperty({ example: 6, description: 'Dias de atraso ou dias até vencer.' }) dias!: number;
}

export class ConsultaDeConversasDto {
  @ApiPropertyOptional({ enum: FILTROS_DE_CONVERSA, default: 'todos' })
  @IsOptional()
  @IsIn(FILTROS_DE_CONVERSA)
  filtro?: FiltroDeConversa;

  @ApiPropertyOptional({
    maxLength: 100,
    description: 'Nome (parte), CPF ou telefone completos; olha o cadastro inteiro.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  busca?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  cursor?: string;
}

export class ConversaDto {
  @ApiProperty({ format: 'uuid' }) alunoId!: string;
  @ApiProperty({ example: 'Rafael Souza' }) nome!: string;
  @ApiProperty({ enum: SITUACOES_NO_ATENDIMENTO }) situacao!: SituacaoNoAtendimento;
  @ApiProperty({ example: 'Oi, vou pagar hoje à tarde.' }) previa!: string;
}

export class ContadoresDeConversaDto {
  @ApiProperty({ example: 12 }) em_atraso!: number;
  @ApiProperty({ example: 11 }) a_vencer!: number;
  @ApiProperty({ example: 9 }) sem_treinar!: number;
}

export class PaginaDeConversasDto {
  @ApiProperty({ type: [ConversaDto] }) itens!: ConversaDto[];
  @ApiProperty({ type: ContadoresDeConversaDto }) contadores!: ContadoresDeConversaDto;
  @ApiProperty({ type: String, nullable: true }) proximoCursor!: string | null;
}

export class AlunoDaConversaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Rafael Souza' }) nome!: string;
  @ApiProperty({ type: String, nullable: true, example: '11999990000' }) telefone!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Mensal' }) planoNome!: string | null;
}

export class MensagemDaConversaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['enviada', 'recebida'] }) direcao!: 'enviada' | 'recebida';
  @ApiProperty() texto!: string;
  @ApiProperty({ enum: ['enviada', 'entregue', 'lida', 'falha', 'recebida', 'recusada'] })
  estado!: string;
  @ApiProperty({ enum: ['whatsapp', 'email'] }) canal!: string;
  @ApiProperty({ format: 'date-time' }) criadaEm!: string;
}

export class ResumoDaConversaDto {
  @ApiProperty({ type: Number, nullable: true, example: 11900 }) valorCentavos!: number | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) vencimento!: string | null;
  @ApiProperty({
    example: 11900,
    description: 'Saldo vencido; sem atraso, o saldo da próxima parcela.',
  })
  emAbertoCentavos!: number;
  @ApiProperty({ type: String, format: 'date', nullable: true }) ultimaPresenca!: string | null;
}

export class AvisoDeEncerramentoDto {
  @ApiProperty({ example: 1 }) encerraEmDias!: number;
  @ApiProperty({ example: 7 }) toleranciaDias!: number;
}

export class ParcelaEmFocoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 11900 }) saldoCentavos!: number;
  @ApiProperty({ format: 'date' }) vencimento!: string;
}

export class DetalheDaConversaDto {
  @ApiProperty({ type: AlunoDaConversaDto }) aluno!: AlunoDaConversaDto;
  @ApiProperty({ enum: SITUACOES_NO_ATENDIMENTO }) situacao!: SituacaoNoAtendimento;
  @ApiProperty({ example: 6 }) diasDeAtraso!: number;
  @ApiProperty({ type: [MensagemDaConversaDto], description: 'Da mais antiga à mais nova.' })
  mensagens!: MensagemDaConversaDto[];
  @ApiProperty({ type: ResumoDaConversaDto }) resumo!: ResumoDaConversaDto;
  @ApiProperty({ type: AvisoDeEncerramentoDto, nullable: true })
  avisoDeEncerramento!: AvisoDeEncerramentoDto | null;
  @ApiProperty({
    type: ParcelaEmFocoDto,
    nullable: true,
    description: 'A parcela a receber mais antiga: a das ações rápidas e do balcão.',
  })
  parcela!: ParcelaEmFocoDto | null;
}

export class MensagemDaRecepcaoDto {
  @ApiProperty({ maxLength: 1000, example: 'Combinado! Qualquer dúvida estamos por aqui.' })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  texto!: string;
}

export class EnvioDaRecepcaoDto {
  @ApiProperty() enviada!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'O aluno não tem telefone nem e-mail cadastrados.',
  })
  motivo!: string | null;
}

export class MensagemDaRecepcaoAoVivoDto {
  @ApiProperty({ enum: ['mensagem'] }) tipo!: 'mensagem';
  @ApiProperty({ format: 'uuid' }) alunoId!: string;
  @ApiProperty({ format: 'uuid' }) mensagemId!: string;
}

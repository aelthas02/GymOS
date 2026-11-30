import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { FINALIDADES, type Finalidade } from '../../../platform/domain/consentimento';
import { SituacaoDoAlunoDto } from './dto';

const FINALIDADES_COM_ACEITE = FINALIDADES.filter((finalidade) => finalidade !== 'transacional');

export class MeuPlanoDto {
  @ApiProperty({ example: 'Mensal' })
  nome!: string;

  @ApiProperty({ type: [String], example: ['Musculação', 'Aulas'] })
  modalidades!: string[];

  @ApiProperty({ example: 11900 })
  valorDaParcelaCentavos!: number;
}

export class MeuContratoDto extends SituacaoDoAlunoDto {
  @ApiProperty({ example: 'Pedro Almeida' })
  nome!: string;

  @ApiProperty({ format: 'date' })
  alunoDesde!: string;

  @ApiProperty({ type: MeuPlanoDto, nullable: true })
  plano!: MeuPlanoDto | null;

  @ApiProperty({ type: Number, nullable: true, example: 25 })
  diasParaOFim!: number | null;

  @ApiProperty({ description: 'Contrato em curso a 30 dias ou menos do fim da vigência.' })
  avisarRenovacao!: boolean;

  @ApiProperty()
  podeTrancar!: boolean;

  @ApiProperty({ example: 90 })
  trancamentoMaximoDias!: number;
}

export class MeuConsentimentoDto {
  @ApiProperty({ enum: FINALIDADES })
  finalidade!: Finalidade;

  @ApiProperty()
  aceito!: boolean;
}

export class MeusDadosDto {
  @ApiProperty()
  nome!: string;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true })
  telefone!: string | null;

  @ApiProperty({ description: 'Só dígitos.' })
  cpf!: string;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  dataNascimento!: string | null;

  @ApiProperty({ type: [MeuConsentimentoDto] })
  consentimentos!: MeuConsentimentoDto[];

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  exclusaoSolicitadaEm!: string | null;
}

export class DecidirConsentimentoDto {
  @ApiProperty({ enum: FINALIDADES_COM_ACEITE })
  @IsIn(FINALIDADES_COM_ACEITE)
  finalidade!: Finalidade;

  @ApiProperty({ enum: ['aceite', 'revogacao'] })
  @IsIn(['aceite', 'revogacao'])
  decisao!: 'aceite' | 'revogacao';
}

export class ExportacaoDosMeusDadosDto {
  @ApiProperty({ format: 'uuid' })
  alunoId!: string;

  @ApiProperty({ format: 'date-time' })
  geradaEm!: string;

  @ApiProperty({ type: Object, description: 'O que cada domínio guarda do aluno.' })
  dominios!: Record<string, unknown>;
}

export class PedidoDeExclusaoDto {
  @ApiProperty({ format: 'date-time' })
  solicitadaEm!: string;
}

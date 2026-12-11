import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';
import { FORMAS_DO_BALCAO, type FormaDoBalcao } from '../../../cobranca/domain/pagamento';
import type { DiaRelativo } from '../../application/consultas';
import { FORMAS_DA_VENDA_DE_PACOTE, type FormaDaVendaDePacote } from '../../application/pacotes';
import { FORMATO_DE_HORARIO } from '../../domain/agenda';
import {
  LIMITES_DO_PACOTE,
  SITUACOES_DA_SESSAO,
  type SituacaoDaSessao,
} from '../../domain/personal';

const FORMATO_DE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const DIAS_RELATIVOS: readonly DiaRelativo[] = ['hoje', 'amanha', 'outro'];
const SITUACOES_NO_APP = ['aguardando', 'confirmada'] as const;

const data = () => ApiProperty({ type: String, format: 'date', example: '2026-11-19' });
const horario = () => ApiProperty({ type: String, example: '17:00' });
const inteiro = () => ApiProperty({ type: 'integer' });
const textoNulo = () => ApiProperty({ type: String, nullable: true });
const uuid = () => ApiProperty({ type: String, format: 'uuid' });
const situacaoDaSessao = () =>
  ApiProperty({ enum: SITUACOES_DA_SESSAO, enumName: 'SituacaoDaSessaoDePersonal' });

export class ConfiguracaoDePersonalDto {
  @inteiro() @IsInt() duracaoMinutos!: number;
  @inteiro() @IsInt() validadeDias!: number;
  @inteiro() @IsInt() cancelamentoSemPerderHoras!: number;
  @inteiro() @IsInt() lembreteHorasAntes!: number;
}

export class ProfessorDoPersonalDto {
  @uuid() id!: string;
  @ApiProperty() nome!: string;
}

// ---------- Painel ----------

export class ResumoDoPersonalDto {
  @inteiro() sessoesNaSemana!: number;
  @inteiro() sessoesHoje!: number;
  @inteiro() pacotesAtivos!: number;
  @inteiro() receitaNoMesCentavos!: number;
  @data() mes!: string;
  @inteiro() pacotesAcabando!: number;
  @inteiro() sessoesDoPacoteAcabando!: number;
}

export class SessaoDePersonalDto {
  @uuid() id!: string;
  @uuid() alunoId!: string;
  @ApiProperty() alunoNome!: string;
  @ApiProperty() professorNome!: string;
  @situacaoDaSessao() situacao!: SituacaoDaSessao;
  @data() data!: string;
  @horario() horario!: string;
  @ApiProperty({ enum: DIAS_RELATIVOS, enumName: 'DiaRelativoDaSessao' }) dia!: DiaRelativo;
}

export class SessaoDePersonalAbertaDto extends SessaoDePersonalDto {
  @inteiro() duracaoMinutos!: number;
  @inteiro() pacoteSessoes!: number;
  @inteiro() pacoteRestantes!: number;
  @data() pacoteVenceEm!: string;
  @ApiProperty() podeConfirmar!: boolean;
  @ApiProperty() podeRegistrarPresenca!: boolean;
  @ApiProperty() podeRemarcar!: boolean;
  @ApiProperty() podeCancelar!: boolean;
  @uuid() professorId!: string;
}

export class HorarioDaSessaoDto {
  @uuid() @IsUUID() professorId!: string;
  @data() @Matches(FORMATO_DE_DATA) data!: string;
  @horario() @IsString() @Matches(FORMATO_DE_HORARIO) horario!: string;
}

export class NovaSessaoDto extends HorarioDaSessaoDto {
  @uuid() @IsUUID() alunoId!: string;
}

export class CancelamentoDaSessaoDto {
  @ApiProperty({ description: 'A sessão voltou ao pacote.' }) sessaoDevolvida!: boolean;
}

export class PacoteDeSessoesDto {
  @uuid() id!: string;
  @uuid() alunoId!: string;
  @ApiProperty() alunoNome!: string;
  @inteiro() sessoes!: number;
  @inteiro() restantes!: number;
  @data() venceEm!: string;
  @ApiProperty() aguardandoPagamento!: boolean;
  @inteiro() valorCentavos!: number;
  @uuid() professorId!: string;
}

export class PaginaDePacotesDto {
  @ApiProperty({ type: [PacoteDeSessoesDto] }) itens!: PacoteDeSessoesDto[];
  @textoNulo() proximoCursor!: string | null;
}

export class ConsultaDePacotesQueryDto {
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() cursor?: string;
}

export class VendaDePacoteDto {
  @uuid() @IsUUID() alunoId!: string;
  @uuid() @IsUUID() professorId!: string;

  @ApiProperty({ type: 'integer', minimum: 1, maximum: LIMITES_DO_PACOTE.sessoes })
  @IsInt()
  @Min(1)
  @Max(LIMITES_DO_PACOTE.sessoes)
  sessoes!: number;

  @ApiProperty({ type: 'integer', minimum: 1, maximum: LIMITES_DO_PACOTE.valorCentavos })
  @IsInt()
  @Min(1)
  @Max(LIMITES_DO_PACOTE.valorCentavos)
  valorCentavos!: number;

  @ApiProperty({ enum: FORMAS_DA_VENDA_DE_PACOTE, enumName: 'FormaDaVendaDePacote' })
  @IsIn(FORMAS_DA_VENDA_DE_PACOTE)
  forma!: FormaDaVendaDePacote;
}

export class RecebimentoDoPacoteDto {
  @ApiProperty({ enum: FORMAS_DO_BALCAO, enumName: 'FormaDoBalcaoDoPacote' })
  @IsIn(FORMAS_DO_BALCAO)
  forma!: FormaDoBalcao;

  @ApiPropertyOptional({ type: 'integer', minimum: 0, description: 'Taxa da maquininha.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(LIMITES_DO_PACOTE.valorCentavos)
  taxaCentavos?: number;
}

export class PacoteRecebidoDto {
  @uuid() pagamentoId!: string;
}

export class ComoPagarOPacoteDto {
  @textoNulo() url!: string | null;
  @textoNulo() pixCopiaECola!: string | null;
}

export class PacoteVendidoDto extends ComoPagarOPacoteDto {
  @uuid() id!: string;
}

// ---------- App do aluno ----------

export class PacoteNoAppDto {
  @uuid() id!: string;
  @inteiro() sessoes!: number;
  @inteiro() restantes!: number;
  @inteiro() vencidas!: number;
  @data() venceEm!: string;
  @ApiProperty() aguardandoPagamento!: boolean;
  @ApiProperty({ type: ComoPagarOPacoteDto, nullable: true })
  pagamento!: ComoPagarOPacoteDto | null;
  @inteiro() valorCentavos!: number;
  @ApiProperty({
    type: 'integer',
    description: 'Até quantas vezes o pacote que espera pagamento pode ser pago no cartão.',
  })
  parcelasNoCartao!: number;
}

export class PagarPacoteComCartaoDto {
  @ApiProperty({ format: 'uuid', description: 'Um dos cartões salvos do aluno.' })
  @IsUUID()
  cartaoId!: string;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 12,
    description: 'Sem valor, à vista; até parcelasNoCartao do pacote.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  parcelas?: number;
}

export class SessaoNoAppDto {
  @uuid() id!: string;
  @data() data!: string;
  @horario() horario!: string;
  @inteiro() duracaoMinutos!: number;
  @ApiProperty({ enum: SITUACOES_NO_APP, enumName: 'SituacaoDaSessaoNoApp' })
  situacao!: (typeof SITUACOES_NO_APP)[number];
  @uuid() professorId!: string;
  @ApiProperty() professorNome!: string;
  @ApiProperty() cancelamentoDevolveASessao!: boolean;
  @ApiProperty({ description: 'Ainda no prazo para remarcar sem perder a sessão.' })
  podeRemarcar!: boolean;
}

export class PersonalNoAppDto {
  @inteiro() sessoesRestantes!: number;
  @inteiro() cancelamentoSemPerderHoras!: number;
  @inteiro() duracaoMinutos!: number;
  @ApiProperty({ type: [PacoteNoAppDto] }) pacotes!: PacoteNoAppDto[];
  @ApiProperty({ type: [SessaoNoAppDto] }) proximas!: SessaoNoAppDto[];
  @ApiProperty({ type: [ProfessorDoPersonalDto] }) professores!: ProfessorDoPersonalDto[];
}

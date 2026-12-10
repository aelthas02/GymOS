import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, IsUrl, Matches, MaxLength, ValidateIf } from 'class-validator';
import {
  type ContatosDaAcademia,
  FORMATO_DO_INSTAGRAM,
  FORMATO_DO_TELEFONE,
} from '../../../domain/contatos';

const preenchido = (_dto: unknown, valor: unknown): boolean => valor !== null && valor !== '';

/** Contatos da academia (E1). Campo vazio é `null`; a Ajuda do app mostra só os preenchidos. */
export class ContatosDaAcademiaDto implements ContatosDaAcademia {
  @ApiProperty({
    type: String,
    nullable: true,
    example: '1133334444',
    description: 'Só dígitos, com DDD.',
  })
  @ValidateIf(preenchido)
  @Matches(FORMATO_DO_TELEFONE, { message: 'telefone deve ter DDD e 8 ou 9 dígitos' })
  telefone!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '11999998888',
    description: 'Só dígitos, com DDD.',
  })
  @ValidateIf(preenchido)
  @Matches(FORMATO_DO_TELEFONE, { message: 'whatsapp deve ter DDD e 8 ou 9 dígitos' })
  whatsapp!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'contato@academia.com.br' })
  @ValidateIf(preenchido)
  @IsEmail({}, { message: 'email inválido' })
  @MaxLength(254)
  email!: string | null;

  @ApiProperty({ type: String, nullable: true, maxLength: 200 })
  @ValidateIf(preenchido)
  @IsString()
  @MaxLength(200)
  endereco!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: 300,
    description: 'Texto livre; uma linha por período.',
  })
  @ValidateIf(preenchido)
  @IsString()
  @MaxLength(300)
  horario!: string | null;

  @ApiProperty({ type: String, nullable: true, format: 'uri', maxLength: 300 })
  @ValidateIf(preenchido)
  @IsUrl(
    { require_protocol: true, protocols: ['http', 'https'] },
    { message: 'site deve ser uma URL http(s)' },
  )
  @MaxLength(300)
  site!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'academiaritmo',
    description: 'Nome do perfil; o "@" é opcional.',
  })
  @ValidateIf(preenchido)
  @Matches(new RegExp(`^@?${FORMATO_DO_INSTAGRAM.source.slice(1)}`), {
    message: 'instagram deve ser o nome do perfil',
  })
  instagram!: string | null;
}

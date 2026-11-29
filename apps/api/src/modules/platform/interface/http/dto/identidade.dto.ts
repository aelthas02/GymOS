import { ApiProperty } from '@nestjs/swagger';
import {
  isURL,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateBy,
  ValidateIf,
} from 'class-validator';
import {
  ehCaminhoDoLogotipo,
  FORMATO_DA_COR,
  type IdentidadeDoTenant,
} from '../../../domain/tenant';

/** URL http(s) ou o caminho do logotipo enviado em `POST /tenant/logotipo`. */
const EhEnderecoDeLogotipo = (): PropertyDecorator =>
  ValidateBy({
    name: 'ehEnderecoDeLogotipo',
    validator: {
      validate: (valor: unknown) =>
        typeof valor === 'string' &&
        (ehCaminhoDoLogotipo(valor) ||
          isURL(valor, {
            require_tld: false,
            require_protocol: true,
            protocols: ['http', 'https'],
          })),
      defaultMessage: () => 'logotipoUrl deve ser uma URL http(s) ou um logotipo enviado',
    },
  });

export class IdentidadeDoTenantDto implements IdentidadeDoTenant {
  @ApiProperty({ example: 'Academia Ritmo', maxLength: 80 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  nome!: string;

  @ApiProperty({ example: '#22C98A', pattern: FORMATO_DA_COR.source })
  @Matches(FORMATO_DA_COR, { message: 'corDestaque deve estar no formato #RRGGBB' })
  corDestaque!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    format: 'uri-reference',
    maxLength: 2048,
  })
  @ValidateIf((_dto, valor) => valor !== null)
  @EhEnderecoDeLogotipo()
  @MaxLength(2048)
  logotipoUrl!: string | null;
}

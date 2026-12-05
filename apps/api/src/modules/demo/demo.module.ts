import { Module } from '@nestjs/common';
import type { Env } from '../../config/env';
import { ENV } from '../../config/env.module';
import { EntradaNaDemo } from './application/entrada-na-demo';
import { LinksDeDemonstracao } from './application/links';
import { AlunosModule } from '../alunos/alunos.module';
import { RestauracaoDaDemo } from './infra/restauracao';
import { LimpezaDaDemoPrisma } from './infra/limpeza.prisma';
import { ResetDiarioDaDemo } from './infra/reset-diario';
import { RestauracaoDaDemoController } from './interface/http/restauracao.controller';
import {
  AssinaturaDeLinks,
  CONFIGURACAO_DA_DEMO,
  type ConfiguracaoDaDemo,
  LimpezaDaDemo,
  RepositorioDeLinksDeDemonstracao,
} from './application/portas';
import { AssinaturaDeLinksJwt } from './infra/assinatura-de-links.jwt';
import { RepositorioDeLinksDeDemonstracaoPrisma } from './infra/links.prisma';
import { DemoController } from './interface/http/demo.controller';
import { LinksDoPainelController } from './interface/http/links.controller';

/**
 * Entrada na academia de demonstração (D2): botão "Entrar com conta de teste", link mágico assinado
 * com validade, revogação e contagem de usos, tudo atrás de DEMO_LOGIN_ENABLED. A geração e a
 * revogação são da operação (`pnpm gymos demo-link`) e, no D5, do painel.
 */
@Module({
  imports: [AlunosModule],
  controllers: [DemoController, LinksDoPainelController, RestauracaoDaDemoController],
  providers: [
    {
      provide: CONFIGURACAO_DA_DEMO,
      useFactory: (env: Env): ConfiguracaoDaDemo => ({
        habilitada: env.DEMO_LOGIN_ENABLED,
        tenantId: env.DEMO_TENANT_ID,
        validadePadraoHoras: env.DEMO_LINK_TTL_HOURS,
        vendedores: env.DEMO_TENANTS_VENDEDORES,
      }),
      inject: [ENV],
    },
    { provide: RepositorioDeLinksDeDemonstracao, useClass: RepositorioDeLinksDeDemonstracaoPrisma },
    { provide: AssinaturaDeLinks, useClass: AssinaturaDeLinksJwt },
    EntradaNaDemo,
    LinksDeDemonstracao,
    { provide: LimpezaDaDemo, useClass: LimpezaDaDemoPrisma },
    RestauracaoDaDemo,
    ResetDiarioDaDemo,
  ],
  exports: [LinksDeDemonstracao],
})
export class DemoModule {}

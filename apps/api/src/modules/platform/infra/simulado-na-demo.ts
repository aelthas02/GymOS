import { Logger } from '@nestjs/common';
import type { ContextoDoTenant } from './contexto/contexto-do-tenant';

/**
 * Na academia demo nada sai do sistema (D3): a porta com provedor real é trocada pelo adapter fake
 * quando o tenant do contexto é o da demonstração. Pagamento, fiscal e WhatsApp só têm adapter fake,
 * e a demo não tem agente de catraca; quem ganhar provedor real passa por aqui.
 */
export function simuladoNaDemo<T>(
  porta: string,
  real: T,
  fake: T,
  contexto: ContextoDoTenant,
  tenantDemoId: string,
): () => T {
  const logger = new Logger('ModoDemo');
  return () => {
    if (contexto.estado()?.tenant?.id !== tenantDemoId) {
      return real;
    }
    logger.log(`Academia demo: ${porta} simulado, o provedor real não é chamado.`);
    return fake;
  };
}

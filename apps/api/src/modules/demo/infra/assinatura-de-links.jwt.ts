import { Inject, Injectable } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Env } from '../../../config/env';
import { ENV } from '../../../config/env.module';
import { AssinaturaDeLinks, type ConteudoDoLink, type LinkLido } from '../application/portas';

const EMISSOR = 'gymos';
const PUBLICO = 'gymos-demo-link';

interface Reivindicacoes {
  jti?: unknown;
  tid?: unknown;
  demo?: unknown;
  tenant?: unknown;
}

function conteudo(reivindicacoes: Reivindicacoes): ConteudoDoLink | null {
  const { jti, tid, demo, tenant } = reivindicacoes;
  return typeof jti === 'string' && typeof tid === 'string' && demo === true && tenant === 'demo'
    ? { linkId: jti, tenantId: tid }
    : null;
}

/**
 * JWT HS256 do link mágico. A chave é derivada do AUTH_JWT_SECRET só para os links: um token de link
 * nunca passa por token de acesso, nem o contrário (chave, `aud` e claims diferentes).
 */
@Injectable()
export class AssinaturaDeLinksJwt extends AssinaturaDeLinks {
  private readonly chave: string;

  constructor(@Inject(ENV) env: Env) {
    super();
    this.chave = createHmac('sha256', env.AUTH_JWT_SECRET).update(PUBLICO).digest('hex');
  }

  assinar({ linkId, tenantId }: ConteudoDoLink, expiraEm: Date, agora: Date): string {
    return jwt.sign(
      {
        jti: linkId,
        tid: tenantId,
        tenant: 'demo',
        demo: true,
        iat: Math.floor(agora.getTime() / 1000),
        exp: Math.floor(expiraEm.getTime() / 1000),
      },
      this.chave,
      { algorithm: 'HS256', issuer: EMISSOR, audience: PUBLICO },
    );
  }

  ler(token: string, agora: Date): LinkLido {
    const opcoes = { algorithms: ['HS256' as const], issuer: EMISSOR, audience: PUBLICO };
    try {
      const lido = jwt.verify(token, this.chave, {
        ...opcoes,
        clockTimestamp: Math.floor(agora.getTime() / 1000),
      });
      const valido = typeof lido === 'string' ? null : conteudo(lido as Reivindicacoes);
      return valido ? { tipo: 'ok', ...valido } : { tipo: 'invalido' };
    } catch (erro) {
      if (!(erro instanceof jwt.TokenExpiredError)) {
        return { tipo: 'invalido' };
      }
      // O jsonwebtoken confere a assinatura antes da validade: aqui ela está certa. Relê sem a
      // validade só para saber qual link venceu.
      return this.vencido(token, opcoes);
    }
  }

  private vencido(token: string, opcoes: jwt.VerifyOptions): LinkLido {
    try {
      const lido = jwt.verify(token, this.chave, { ...opcoes, ignoreExpiration: true });
      const vencido = typeof lido === 'string' ? null : conteudo(lido as Reivindicacoes);
      return vencido ? { tipo: 'expirado', ...vencido } : { tipo: 'invalido' };
    } catch {
      return { tipo: 'invalido' };
    }
  }
}

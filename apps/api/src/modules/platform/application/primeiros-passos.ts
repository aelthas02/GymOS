import { Injectable } from '@nestjs/common';
import {
  type DadosDoAssistente,
  PROGRESSO_INICIAL,
  type ProgressoDosPrimeirosPassos,
} from '../domain/primeiros-passos';
import { Relogio } from '../domain/relogio';
import { Auditoria } from './auditoria';
import { RepositorioDeTenants } from './portas';

export type ProgressoParaSalvar = DadosDoAssistente & { passoAtual: number };

/** Persistência do progresso, no cliente transacional do contexto (um registro por tenant). */
export abstract class RepositorioDosPrimeirosPassos {
  abstract obter(): Promise<ProgressoDosPrimeirosPassos | null>;
  abstract salvar(progresso: ProgressoDosPrimeirosPassos): Promise<void>;
}

export interface EstadoDosPrimeirosPassos extends ProgressoDosPrimeirosPassos {
  concluido: boolean;
}

/** Progresso do assistente de configuração (T17): retomar de onde parou e concluir. */
@Injectable()
export class PrimeirosPassosDaAcademia {
  constructor(
    private readonly repositorio: RepositorioDosPrimeirosPassos,
    private readonly tenants: RepositorioDeTenants,
    private readonly auditoria: Auditoria,
    private readonly relogio: Relogio,
  ) {}

  async obter(tenantId: string): Promise<EstadoDosPrimeirosPassos> {
    const progresso = (await this.repositorio.obter()) ?? PROGRESSO_INICIAL;
    return { ...progresso, concluido: await this.configurada(tenantId) };
  }

  async salvar(tenantId: string, novo: ProgressoParaSalvar): Promise<EstadoDosPrimeirosPassos> {
    const atual = await this.repositorio.obter();
    const progresso = { ...novo, concluidoEm: atual?.concluidoEm ?? null };
    await this.repositorio.salvar(progresso);
    return { ...progresso, concluido: await this.configurada(tenantId) };
  }

  /** Marca a academia como configurada; concluir de novo não muda a data nem repete o registro. */
  async concluir(usuarioId: string): Promise<EstadoDosPrimeirosPassos> {
    const atual = (await this.repositorio.obter()) ?? PROGRESSO_INICIAL;
    const progresso = { ...atual, concluidoEm: atual.concluidoEm ?? this.relogio.agora() };
    await this.repositorio.salvar(progresso);
    await this.tenants.marcarConfigurada();
    if (!atual.concluidoEm) {
      const autor = await this.auditoria.autorDoUsuario(usuarioId);
      await this.auditoria.registrarAtividade({
        acao: 'concluiu-primeiros-passos',
        detalhe: 'Configuração inicial da academia',
        quem: { id: usuarioId, nome: autor?.nome ?? 'Usuário removido' },
        papel: autor?.papel ?? '',
      });
    }
    return { ...progresso, concluido: true };
  }

  /** Lido do banco: a identidade do tenant resolvida no início da requisição pode estar velha. */
  private async configurada(tenantId: string): Promise<boolean> {
    return (await this.tenants.porId(tenantId))?.configurada ?? false;
  }
}

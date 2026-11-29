import { Injectable } from '@nestjs/common';
import type { Permissao } from '../domain/permissoes';
import {
  ehAdministrador,
  permissaoQueFalta,
  permissaoQueImpedeAtribuir,
  type TipoDeAcesso,
} from '../domain/tipos-de-acesso';
import { RepositorioDeUsuarios } from './portas';

/**
 * O autor tentou dar um acesso maior que o dele, ou mexer no de um Administrador sem ser um. No HTTP
 * vira 403 e "Tentativa negada".
 */
export class ConcessaoNegadaError extends Error {
  constructor(
    readonly autorId: string,
    readonly permissao: Permissao,
    mensagem = 'Você não pode conceder um acesso maior que o seu.',
  ) {
    super(mensagem);
    this.name = 'ConcessaoNegadaError';
  }
}

type Acesso = Pick<TipoDeAcesso, 'chave' | 'permissoes'>;

const SEM_NADA: Acesso = { chave: null, permissoes: [] };

/**
 * Trava da escalada de privilégio: todo caso de uso que dá acesso a alguém (atribuir um tipo ou marcar
 * permissão num tipo) confere aqui o acesso atual de quem pede. Autor desconhecido ou inativo não
 * concede nada.
 */
@Injectable()
export class ConcessaoDeAcesso {
  constructor(private readonly usuarios: RepositorioDeUsuarios) {}

  /** @throws ConcessaoNegadaError */
  async exigirAtribuicao(autorId: string, tipo: Acesso): Promise<void> {
    this.recusar(autorId, permissaoQueImpedeAtribuir(await this.acessoDe(autorId), tipo));
  }

  /** @throws ConcessaoNegadaError */
  async exigirPermissoes(autorId: string, permissoes: readonly Permissao[]): Promise<void> {
    this.recusar(autorId, permissaoQueFalta(await this.acessoDe(autorId), permissoes));
  }

  /** Para mexer no acesso de quem já é Administrador. @throws ConcessaoNegadaError */
  async exigirAdministrador(autorId: string): Promise<void> {
    if (!ehAdministrador(await this.acessoDe(autorId))) {
      throw new ConcessaoNegadaError(
        autorId,
        'permissoes:editar',
        'Só um Administrador pode alterar o acesso de um Administrador.',
      );
    }
  }

  private async acessoDe(usuarioId: string): Promise<Acesso> {
    const usuario = await this.usuarios.porId(usuarioId);
    return usuario?.ativo ? usuario.tipoDeAcesso : SEM_NADA;
  }

  private recusar(autorId: string, permissao: Permissao | null): void {
    if (permissao) {
      throw new ConcessaoNegadaError(autorId, permissao);
    }
  }
}

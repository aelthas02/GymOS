import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import type { PermissionChange } from '@gymos/ui';
import { finalize, type Observable, tap } from 'rxjs';
import {
  CHAVE_ADMINISTRADOR,
  CHAVE_SEM_ACESSO,
  type TipoDeAcesso,
} from '../../../core/tipos-de-acesso/tipo-de-acesso';
import { aplicarMudanca, linhasDaMatriz, mesmasPermissoes } from '../utils/matriz';

export type EstadoDosTipos = 'carregando' | 'pronto' | 'erro' | 'sem-permissao';

/** Quem tem cada acesso: nomes agrupados por tipo (o "Sem acesso" fica de fora do painel). */
export interface GrupoDeAcesso {
  readonly tipo: TipoDeAcesso;
  readonly nomes: readonly string[];
}

/** Estado da tela Permissões: tipos de acesso, rascunho da matriz do tipo escolhido e gravação. */
@Injectable()
export class TiposDeAcessoStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly permissoes = inject(PERMISSION_CHECKER);

  readonly estado = signal<EstadoDosTipos>('carregando');
  readonly tipos = signal<readonly TipoDeAcesso[]>([]);
  readonly selecionadoId = signal<string | null>(null);
  /** Permissões como estão na matriz, ainda sem salvar. */
  readonly rascunho = signal<readonly string[]>([]);

  readonly salvando = signal(false);
  readonly criando = signal(false);
  readonly quemTem = signal<readonly GrupoDeAcesso[] | null>(null);
  readonly carregandoQuemTem = signal(false);

  readonly selecionado = computed(
    () => this.tipos().find((tipo) => tipo.id === this.selecionadoId()) ?? null,
  );
  /**
   * Só mostram: o Administrador (tem tudo, não se edita), o "Sem acesso" (não entra no painel) e quem
   * não tem `permissoes:editar`.
   */
  readonly somenteLeitura = computed(() => {
    const tipo = this.selecionado();
    return (
      !tipo ||
      tipo.chave === CHAVE_ADMINISTRADOR ||
      tipo.chave === CHAVE_SEM_ACESSO ||
      !this.permissoes.pode('permissoes:editar')
    );
  });
  readonly linhas = computed(() => linhasDaMatriz(this.rascunho(), this.somenteLeitura()));
  readonly alterado = computed(() => {
    const tipo = this.selecionado();
    return tipo !== null && !mesmasPermissoes(tipo.permissoes, this.rascunho());
  });

  carregar(): void {
    this.estado.set('carregando');
    this.api.get('/api/tipos-de-acesso').subscribe({
      next: (tipos) => {
        this.tipos.set(tipos);
        const atual = this.selecionadoId();
        const proximo = tipos.find((tipo) => tipo.id === atual) ?? tipos[0] ?? null;
        this.escolher(proximo?.id ?? null);
        this.estado.set('pronto');
      },
      error: (falha: unknown) =>
        this.estado.set(
          falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro',
        ),
    });
  }

  /** Troca o tipo da matriz; o que não foi salvo no anterior se perde (o "Descartar" implícito). */
  escolher(id: string | null): void {
    this.selecionadoId.set(id);
    this.descartar();
  }

  alterar(mudanca: PermissionChange): void {
    this.rascunho.update((atuais) => aplicarMudanca(atuais, mudanca));
  }

  descartar(): void {
    this.rascunho.set(this.selecionado()?.permissoes ?? []);
  }

  /** Grava a matriz; a API audita "Alterou permissão" como sensível. */
  salvar(): Observable<TipoDeAcesso> | null {
    const tipo = this.selecionado();
    if (!tipo || this.salvando() || !this.alterado()) {
      return null;
    }
    this.salvando.set(true);
    const corpo = { permissoes: [...this.rascunho()] };
    return this.api.put('/api/tipos-de-acesso/{id}', corpo, { caminho: { id: tipo.id } }).pipe(
      tap((salvo) => {
        this.tipos.update((tipos) => tipos.map((item) => (item.id === salvo.id ? salvo : item)));
        // Se o usuário já passou para outro tipo, o rascunho dele fica como está.
        if (this.selecionadoId() === salvo.id) {
          this.descartar();
        }
      }),
      finalize(() => this.salvando.set(false)),
    );
  }

  criar(nome: string): Observable<TipoDeAcesso> {
    this.criando.set(true);
    return this.api.post('/api/tipos-de-acesso', { nome }).pipe(
      tap((novo) => {
        this.tipos.update((tipos) => [...tipos, novo]);
        this.escolher(novo.id);
      }),
      finalize(() => this.criando.set(false)),
    );
  }

  /** "Ver quem tem cada acesso": a equipe agrupada pelo tipo de acesso (uma página de até 100). */
  carregarQuemTem(): void {
    this.carregandoQuemTem.set(true);
    this.api.get('/api/funcionarios', { consulta: { limite: 100 } }).subscribe({
      next: ({ itens }) => {
        this.quemTem.set(
          this.tipos()
            .filter((tipo) => tipo.chave !== CHAVE_SEM_ACESSO)
            .map((tipo) => ({
              tipo,
              nomes: itens
                .filter((funcionario) => funcionario.tipoDeAcesso?.id === tipo.id)
                .map((funcionario) => funcionario.nome),
            })),
        );
        this.carregandoQuemTem.set(false);
      },
      error: () => {
        this.quemTem.set(null);
        this.carregandoQuemTem.set(false);
      },
    });
  }

  fecharQuemTem(): void {
    this.quemTem.set(null);
  }
}

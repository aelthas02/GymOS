import { computed, inject, signal } from '@angular/core';
import type { TableDensity } from '@gymos/ui';
import { armazenamento } from '../sessao/armazenamento-local';
import { AuthStore } from '../sessao/auth.store';

interface PreferenciaSalva {
  readonly densidade?: TableDensity;
  readonly ocultas?: readonly string[];
}

/** Chave do `localStorage` de uma preferência do usuário logado (`gymos.<tipo>.<usuário>.<nome>`). */
export function chaveDoUsuario(tipo: string, nome: string, usuario: string | undefined): string {
  return `gymos.${tipo}.${usuario ?? 'anonimo'}.${nome}`;
}

/**
 * Densidade e colunas escondidas de uma tabela, lembradas por usuário neste navegador. Chame no
 * contexto de injeção (campo do componente); `nome` identifica a tabela (`alunos`, `leads`).
 */
export function preferenciasDeTabela(nome: string) {
  const auth = inject(AuthStore);
  const chave = computed(() => chaveDoUsuario('tabela', nome, auth.perfil()?.id));
  const salva = armazenamento.ler<PreferenciaSalva>(chave()) ?? {};

  const densidade = signal<TableDensity>(salva.densidade === 'compact' ? 'compact' : 'comfortable');
  const ocultas = signal<readonly string[]>(
    Array.isArray(salva.ocultas) ? salva.ocultas.filter((item) => typeof item === 'string') : [],
  );
  const gravar = () =>
    armazenamento.gravar(chave(), { densidade: densidade(), ocultas: ocultas() });

  return {
    densidade: densidade.asReadonly(),
    ocultas: ocultas.asReadonly(),
    mudarDensidade(valor: TableDensity): void {
      densidade.set(valor);
      gravar();
    },
    mudarOcultas(valor: readonly string[]): void {
      ocultas.set(valor);
      gravar();
    },
  };
}

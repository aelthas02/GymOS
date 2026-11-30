// TEMPORÁRIO, REMOVER ANTES DA PRODUÇÃO (docs/acesso-de-teste.md).
// Só usuários fictícios do seed da Academia Ritmo (apps/api/src/seed).
export const SENHA_DO_SEED = 'gymos1234';

export interface PerfilDeTeste {
  rotulo: string;
  identificador: string;
}

export const PERFIS: readonly PerfilDeTeste[] = [
  { rotulo: 'Aluno (Pedro)', identificador: 'pedro.almeida@email.com' },
  { rotulo: 'Em atraso (Rafael)', identificador: '52998224725' },
];

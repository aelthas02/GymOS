// TEMPORÁRIO, REMOVER ANTES DA PRODUÇÃO (docs/acesso-de-teste.md).
// Só usuários fictícios do seed da Academia Ritmo (apps/api/src/seed).
export const SENHA_DO_SEED = 'gymos1234';

export interface PerfilDeTeste {
  rotulo: string;
  identificador: string;
}

export const PERFIS: readonly PerfilDeTeste[] = [
  { rotulo: 'Administrador', identificador: 'admin@academiaritmo.com' },
  { rotulo: 'Gerente', identificador: 'carla@academiaritmo.com' },
  { rotulo: 'Recepção', identificador: 'joao@academiaritmo.com' },
  { rotulo: 'Professor', identificador: 'diego@academiaritmo.com' },
  { rotulo: 'Nutricionista', identificador: 'nutricionista@academiaritmo.com' },
];

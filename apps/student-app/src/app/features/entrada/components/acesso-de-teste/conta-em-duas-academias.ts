// TEMPORÁRIO, REMOVER ANTES DA PRODUÇÃO (docs/acesso-de-teste.md).
// O aluno fictício do seed com cadastro na Ritmo e na Forja (login único): cai na escolha.

export interface ContaDeTeste {
  identificador: string;
  senha: string;
}

export const CONTA_EM_DUAS_ACADEMIAS: ContaDeTeste | null = {
  identificador: 'lucas.andrade@email.com',
  senha: 'gymos1234',
};

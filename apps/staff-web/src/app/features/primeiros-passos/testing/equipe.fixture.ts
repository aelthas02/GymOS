import type { Schemas } from '@gymos/api-contracts';

const TIPOS = ['Gerente', 'Recepção', 'Professor'] as const;

export const tiposDeAcesso: Schemas['TipoDeAcessoDto'][] = TIPOS.map((nome, indice) => ({
  id: `1c9d3a40-5b2e-4a77-8c10-00000000000${indice + 1}`,
  chave: ['gerente', 'recepcao', 'professor'][indice] ?? null,
  nome,
  funcionarios: 1,
  permissoes: ['inicio:ver'],
  somenteLeitura: false,
}));

const PESSOAS = [
  ['Carla Menezes', 'gerente', 'Gerente', 'carla@academiaritmo.com'],
  ['João Batista', 'recepcao', 'Recepção', 'joao@academiaritmo.com'],
  ['Diego Martins', 'professor', 'Professor', 'diego@academiaritmo.com'],
] as const;

/** As três pessoas de `Passo3.html`, já cadastradas. */
export const funcionarios: Schemas['FuncionarioDto'][] = PESSOAS.map(
  ([nome, cargo, cargoNome, email], indice) => ({
    id: `2e8b6f15-4c3a-4d92-9b07-00000000000${indice + 1}`,
    nome,
    cargo,
    cargoNome,
    cargoDescricao: null,
    telefone: null,
    email,
    tipoDeAcesso: { id: tiposDeAcesso[indice]?.id ?? '', nome: cargoNome },
    ativo: true,
    custoMensalCentavos: 0,
    comissaoPontosBase: 0,
  }),
);

export const paginaDaEquipe: Schemas['PaginaDeFuncionariosDto'] = {
  itens: funcionarios,
  total: funcionarios.length,
  pagina: 1,
  limite: 100,
  contadores: {
    todos: 3,
    professor: 1,
    recepcao: 1,
    nutricao: 0,
    limpeza: 0,
    manutencao: 0,
    administrativo: 0,
  },
};

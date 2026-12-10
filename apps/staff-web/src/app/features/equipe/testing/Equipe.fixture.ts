import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { tiposDeAcesso } from '../../permissoes/testing/Permissoes.fixture';
import { respostasDaSessao } from '../../permissoes/testing/sessao.fixture';
import type { Funcionario, PaginaDaEquipe } from '../models/equipe';

const tipoPorNome = (nome: string) => {
  const encontrado = tiposDeAcesso.find((tipo) => tipo.nome === nome);
  return encontrado ? { id: encontrado.id, nome: encontrado.nome } : null;
};

function funcionario(
  numero: number,
  dados: Pick<Funcionario, 'nome' | 'cargo' | 'cargoNome'> & {
    tipo: string | null;
    ativo?: boolean;
  },
): Funcionario {
  const { tipo, ativo = true, ...resto } = dados;
  return {
    id: `3b7d9c40-1e5a-4f62-8d13-00000000000${numero}`,
    cargoDescricao: null,
    telefone: null,
    email: null,
    tipoDeAcesso: tipo ? tipoPorNome(tipo) : null,
    ativo,
    custoMensalCentavos: 0,
    comissaoPontosBase: 0,
    ...resto,
  };
}

/** Linhas de `Equipe.html`, com os nomes e rótulos exatos da tela (Lia e Camila têm acesso lá). */
const itens: Funcionario[] = [
  funcionario(1, {
    nome: 'Diego Martins',
    cargo: 'professor',
    cargoNome: 'Professor',
    tipo: 'Professor',
  }),
  funcionario(2, {
    nome: 'Lia Fernandes',
    cargo: 'professor',
    cargoNome: 'Professora',
    tipo: 'Professor',
  }),
  funcionario(3, {
    nome: 'Camila Rocha',
    cargo: 'professor',
    cargoNome: 'Professora',
    tipo: 'Professor',
  }),
  funcionario(4, {
    nome: 'Renata Alves',
    cargo: 'nutricionista',
    cargoNome: 'Nutricionista',
    tipo: 'Nutricionista',
  }),
  funcionario(5, {
    nome: 'Carla Menezes',
    cargo: 'gerente',
    cargoNome: 'Gerente',
    tipo: 'Gerente',
  }),
  funcionario(6, {
    nome: 'João Batista',
    cargo: 'recepcao',
    cargoNome: 'Recepção',
    tipo: 'Recepção',
  }),
  funcionario(7, {
    nome: 'Marcos Silva',
    cargo: 'manutencao',
    cargoNome: 'Manutenção',
    tipo: null,
  }),
  funcionario(8, {
    nome: 'Dona Neide',
    cargo: 'limpeza',
    cargoNome: 'Limpeza',
    tipo: null,
    ativo: false,
  }),
];

/** "Mostrando 1 a 8 de 24 funcionários" e os contadores dos chips de `Equipe.html`. */
const pagina: PaginaDaEquipe = {
  itens,
  total: 24,
  pagina: 1,
  limite: 8,
  contadores: {
    todos: 24,
    professor: 8,
    recepcao: 4,
    nutricao: 2,
    limpeza: 4,
    manutencao: 2,
    administrativo: 4,
  },
};

/** O que `Equipe.html` mostra preenchido no painel (o teste digita estes valores). */
export const funcionarioDoPainel = {
  nome: 'Renata Alves',
  cargo: 'Nutricionista',
  /** Só dígitos: a máscara mostra "(11) 90000-0000". */
  telefone: '11900000000',
  tipoDeAcesso: 'Nutricionista',
  email: 'renata@academia.com',
} as const;

/** Fixture de `/equipe` (ADR-019): API interceptada, relógio padrão (19/11/2026 09:00). */
export default {
  respostas: [
    ...respostasDaSessao,
    { caminho: '/funcionarios', corpo: pagina },
    { caminho: '/tipos-de-acesso', corpo: tiposDeAcesso },
  ],
} satisfies FixtureDeTela;

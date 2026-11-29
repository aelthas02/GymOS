import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import type { TipoDeAcesso } from '../../../core/tipos-de-acesso/tipos-de-acesso.api';
import { respostasDaSessao } from './sessao.fixture';

const MODULOS = [
  'inicio',
  'recepcao',
  'alunos',
  'planos',
  'financeiro',
  'crm',
  'acesso',
  'treinos',
  'relatorios',
  'equipe',
  'permissoes',
  'configuracoes',
];

const acoes = (modulo: string, ...quais: string[]): string[] =>
  quais.map((acao) => `${modulo}:${acao}`);

/** Gerente como `Permissoes.html` o mostra (a tela, não o padrão do domínio). */
const GERENTE = [
  ...acoes('inicio', 'ver'),
  ...acoes('recepcao', 'ver', 'criar'),
  ...acoes('alunos', 'ver', 'criar', 'editar'),
  ...acoes('planos', 'ver', 'criar'),
  ...acoes('financeiro', 'ver'),
  ...acoes('crm', 'ver', 'criar', 'editar'),
  ...acoes('acesso', 'ver', 'criar'),
  ...acoes('treinos', 'ver', 'criar', 'editar'),
  ...acoes('relatorios', 'ver'),
  ...acoes('equipe', 'ver'),
  ...acoes('configuracoes', 'ver'),
  ...['identidade', 'catraca', 'contratos', 'senha'].flatMap((secao) =>
    acoes(`configuracoes.${secao}`, 'ver', 'editar'),
  ),
];

const tipo = (
  numero: number,
  nome: string,
  chave: string,
  funcionarios: number,
  permissoes: string[],
): TipoDeAcesso => ({
  id: `0d2f5c0e-6a6e-4f55-8a43-0d0b2a1f0a0${numero}`,
  nome,
  chave,
  funcionarios,
  permissoes,
});

/** Tipos de acesso da lateral de `Permissoes.html`, com as contagens exatas da tela. */
export const tiposDeAcesso: TipoDeAcesso[] = [
  tipo(
    1,
    'Administrador',
    'administrador',
    2,
    MODULOS.flatMap((modulo) => acoes(modulo, 'ver', 'criar', 'editar', 'excluir')),
  ),
  tipo(2, 'Gerente', 'gerente', 1, GERENTE),
  tipo(3, 'Recepção', 'recepcao', 4, [
    ...acoes('inicio', 'ver'),
    ...acoes('recepcao', 'ver', 'criar', 'editar'),
    ...acoes('alunos', 'ver', 'criar', 'editar'),
    ...acoes('configuracoes', 'ver'),
    ...acoes('configuracoes.senha', 'ver', 'editar'),
  ]),
  tipo(4, 'Professor', 'professor', 8, [
    ...acoes('inicio', 'ver'),
    ...acoes('alunos', 'ver'),
    ...acoes('treinos', 'ver', 'criar', 'editar'),
    ...acoes('configuracoes', 'ver'),
    ...acoes('configuracoes.senha', 'ver', 'editar'),
  ]),
  tipo(5, 'Nutricionista', 'nutricionista', 2, [
    ...acoes('inicio', 'ver'),
    ...acoes('alunos', 'ver'),
    ...acoes('configuracoes', 'ver'),
    ...acoes('configuracoes.senha', 'ver', 'editar'),
  ]),
  tipo(6, 'Sem acesso', 'sem-acesso', 7, []),
];

/** Fixture de `/permissoes` (ADR-019): API interceptada, relógio padrão (19/11/2026 09:00). */
export default {
  respostas: [...respostasDaSessao, { caminho: '/tipos-de-acesso', corpo: tiposDeAcesso }],
} satisfies FixtureDeTela;

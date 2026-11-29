import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { respostasDaSessao } from './sessao.fixture';

const CARLA = '6c1d8e52-0b3a-4d17-9f40-0000000000c1';
const JOAO = '6c1d8e52-0b3a-4d17-9f40-0000000000c2';
const DIEGO = '6c1d8e52-0b3a-4d17-9f40-0000000000c3';
const ADMIN = '6c1d8e52-0b3a-4d17-9f40-0000000000c4';

type DadosDaAtividade = Pick<
  Schemas['AtividadeDto'],
  'quando' | 'quem' | 'quemId' | 'papel' | 'acaoTexto' | 'moduloTexto' | 'modulo' | 'detalhe'
> & { sensivel?: boolean };

function atividade(numero: number, dados: DadosDaAtividade): Schemas['AtividadeDto'] {
  const { sensivel = false, ...resto } = dados;
  return {
    id: `9e4a2b61-7c3d-4b85-a1f0-00000000000${numero}`,
    acao: `acao-${numero}`,
    etiqueta: sensivel ? 'Sensível' : null,
    sensivel,
    ...resto,
  };
}

/** Linhas de `Log.html`, na ordem "sensíveis em destaque" da tela (o relógio é 19/11 09:50). */
const itens: Schemas['AtividadeDto'][] = [
  atividade(1, {
    quando: '2026-11-19T09:41:00-03:00',
    quem: 'Carla Menezes',
    quemId: CARLA,
    papel: 'Gerente',
    acaoTexto: 'Alterou valor',
    modulo: 'planos',
    moduloTexto: 'Planos',
    detalhe: 'Plano Mensal: R$ 109,00 para R$ 119,00',
    sensivel: true,
  }),
  atividade(2, {
    quando: '2026-11-19T09:12:00-03:00',
    quem: 'Administrador',
    quemId: ADMIN,
    papel: 'Administrador',
    acaoTexto: 'Alterou permissão',
    modulo: 'permissoes',
    moduloTexto: 'Permissões',
    detalhe: 'Recepção: exclusão de aluno desmarcada',
    sensivel: true,
  }),
  atividade(3, {
    quando: '2026-11-19T08:55:00-03:00',
    quem: 'João Batista',
    quemId: JOAO,
    papel: 'Recepção',
    acaoTexto: 'Cadastrou aluno',
    modulo: 'alunos',
    moduloTexto: 'Alunos',
    detalhe: 'Larissa Nunes, plano Anual',
  }),
  atividade(4, {
    quando: '2026-11-18T18:20:00-03:00',
    quem: 'Carla Menezes',
    quemId: CARLA,
    papel: 'Gerente',
    acaoTexto: 'Enviou cobrança em lote',
    modulo: 'alunos',
    moduloTexto: 'Alunos',
    detalhe: '12 alunos por WhatsApp',
  }),
  atividade(5, {
    quando: '2026-11-18T16:05:00-03:00',
    quem: 'Administrador',
    quemId: ADMIN,
    papel: 'Administrador',
    acaoTexto: 'Alterou configuração financeira',
    modulo: 'configuracoes',
    moduloTexto: 'Configurações',
    detalhe: 'Tolerância de atraso: 3 para 7 dias',
    sensivel: true,
  }),
  atividade(6, {
    quando: '2026-11-18T11:30:00-03:00',
    quem: 'Diego Martins',
    quemId: DIEGO,
    papel: 'Professor',
    acaoTexto: 'Editou ficha de treino',
    modulo: 'treinos',
    moduloTexto: 'Treinos',
    detalhe: 'Paulo Reis, treino A',
  }),
  atividade(7, {
    quando: '2026-11-17T17:48:00-03:00',
    quem: 'João Batista',
    quemId: JOAO,
    papel: 'Recepção',
    acaoTexto: 'Excluiu aluno',
    modulo: 'alunos',
    moduloTexto: 'Alunos',
    detalhe: 'Cadastro duplicado: Marcelo Dias',
    sensivel: true,
  }),
  atividade(8, {
    quando: '2026-11-17T09:02:00-03:00',
    quem: 'Carla Menezes',
    quemId: CARLA,
    papel: 'Gerente',
    acaoTexto: 'Trocou a cor do app',
    modulo: 'configuracoes',
    moduloTexto: 'Configurações',
    detalhe: 'Verde para azul',
  }),
];

/** Fixture de `/permissoes/log` (ADR-019): API interceptada, relógio 19/11/2026 09:50 (o da tela). */
export default {
  relogio: '2026-11-19T09:50:00-03:00',
  respostas: [
    ...respostasDaSessao,
    {
      caminho: '/usuarios',
      corpo: [
        { id: ADMIN, nome: 'Administrador', ativo: true },
        { id: CARLA, nome: 'Carla Menezes', ativo: true },
        { id: DIEGO, nome: 'Diego Martins', ativo: true },
        { id: JOAO, nome: 'João Batista', ativo: true },
      ] satisfies Schemas['UsuarioDoPainelDto'][],
    },
    {
      caminho: /^\/auditoria\/atividades\?/,
      corpo: { itens, proximoCursor: null } satisfies Schemas['PaginaDoLogDto'],
    },
  ],
} satisfies FixtureDeTela;

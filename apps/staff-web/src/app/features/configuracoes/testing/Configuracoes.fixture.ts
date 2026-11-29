import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';

const tenant: Schemas['IdentidadeDoTenantDto'] = {
  nome: 'Academia Ritmo',
  corDestaque: '#22C98A',
  logotipoUrl: null,
};

const sessao: Schemas['SessaoDto'] = {
  accessToken: 'gymos-dev-token-de-fixture-troque-fora-do-dev',
  expiraEm: '2026-11-19T12:10:00.000Z',
};

const MODULOS_DO_MENU = [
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
  'aulas',
  'marketing',
  'loja',
  'saude',
];

const SECOES = [
  'identidade',
  'redes-sociais',
  'alertas',
  'fiscal',
  'catraca',
  'contratos',
  'senha',
];

const ACOES = ['ver', 'criar', 'editar', 'excluir'];

/**
 * Permissões do **Administrador** (vê e edita todos os blocos). O nome do tipo é "Gerente" só porque
 * o cabeçalho de `Configuracoes.html` diz "Seu acesso: Gerente" (docs/design/inconsistencias.md).
 */
const perfil: Schemas['PerfilDto'] = {
  id: '5f0b5a52-0f6a-4d6b-9d37-6f0f7d6d0c01',
  tipo: 'staff',
  nome: 'Carla Menezes',
  email: 'carla@academiaritmo.com',
  tipoDeAcesso: { id: '0d2f5c0e-6a6e-4f55-8a43-0d0b2a1f0a01', nome: 'Gerente' },
  modulos: ['aulas', 'marketing', 'loja', 'saude'],
  permissoes: [
    ...MODULOS_DO_MENU.map((modulo) => `${modulo}:ver`),
    ...SECOES.flatMap((secao) => ACOES.map((acao) => `configuracoes.${secao}:${acao}`)),
  ],
};

const conexoes: Schemas['ConexaoMetaDto'][] = [
  {
    canal: 'instagram',
    estado: 'conectado',
    contaNome: '@academiaritmo (conta comercial)',
    expiraEm: '2027-01-18T12:00:00.000Z',
    conectadoEm: '2026-11-01T12:00:00.000Z',
  },
  {
    canal: 'facebook',
    estado: 'conectado',
    contaNome: 'Página Academia Ritmo',
    expiraEm: '2027-01-18T12:00:00.000Z',
    conectadoEm: '2026-11-01T12:00:00.000Z',
  },
  {
    canal: 'whatsapp',
    estado: 'verificacao_pendente',
    contaNome: '(11) 99999-0000 (WhatsApp Business)',
    expiraEm: null,
    conectadoEm: null,
  },
];

export const alertas: Schemas['ConfiguracaoDosAlertasDto'] = {
  diasSemTreinar: 7,
  urgenteAposDias: 15,
  quedaPercentual: 40,
  ignorarFeriasETrancados: true,
  horaDaVerificacao: '08:00',
  destinatarios: ['professor', 'recepcao'],
  mensagemAoAluno: true,
};

const previa: Schemas['PreviaDosAlertasDto'] = { total: 27, urgentes: 8, comuns: 19 };

/** CNPJ da tela: o dígito verificador está errado, e o validador o recusa ao salvar. */
const fiscais: Schemas['DadosFiscaisDto'] = {
  razaoSocial: 'Academia Ritmo Ltda',
  cnpj: '12.345.678/0001-90',
  regime: 'Simples Nacional',
  municipio: 'São Paulo - SP',
  codigoDoServico: '06.04 - Academia e ginástica',
  aliquotaIssPontosBase: 250,
  emitirNfseAoConfirmar: true,
  emitirNfceNaVenda: true,
  enviarAoAluno: true,
  emitirEmLote: false,
  certificado: { validade: '2027-08-14', situacao: 'valido' },
  emissor: { provedor: 'fiscal-fake', conectado: true },
  preenchido: true,
};

const AGENTE = '3c9d1a77-2f10-4a6e-9d52-7b0a1c2d3e01';

const dispositivos: Schemas['ListaDeDispositivosDto'] = {
  itens: [
    {
      id: '9b1e4c20-8d31-4f7a-a1c6-5e2f0b9d7a01',
      nome: 'Catraca facial, modelo X',
      tipo: 'catraca',
      local: 'Entrada principal',
      metodos: ['facial', 'biometria'],
      unidadeId: null,
      agenteId: AGENTE,
      online: true,
      ultimoBatimentoEm: '2026-11-19T11:59:40.000Z',
    },
  ],
};

const agentes: Schemas['ListaDeAgentesDto'] = {
  itens: [
    {
      id: AGENTE,
      nome: 'Computador da recepção',
      online: true,
      versaoDoAgente: '1.0.0',
      ultimoBatimentoEm: '2026-11-19T11:59:40.000Z',
      ultimaSincronizacaoEm: '2026-11-19T11:58:00.000Z',
      revogadoEm: null,
      pareadoEm: '2026-11-01T12:00:00.000Z',
    },
  ],
};

export const contratos: Schemas['ConfiguracaoDeContratoDto'] = {
  toleranciaDias: 7,
  reativacaoDias: 30,
  trancamentoMaximoDias: 90,
};

/** Fixture de `/configuracoes` (ADR-019), relógio padrão (19/11/2026 09:00). */
export default {
  respostas: [
    { caminho: '/public/tenant', corpo: tenant },
    { caminho: '/auth/staff/refresh', metodo: 'POST', corpo: sessao },
    { caminho: '/me', corpo: perfil },
    { caminho: '/integracoes/meta', corpo: conexoes },
    { caminho: '/configuracoes/alertas', corpo: alertas },
    { caminho: '/configuracoes/alertas/previa', corpo: previa },
    { caminho: '/configuracoes/fiscal', corpo: fiscais },
    { caminho: '/dispositivos', corpo: dispositivos },
    // A tela de referência não tem "Baixar agente": o link só aparece com instalador publicado.
    { caminho: '/public/tenant/agente-catraca', corpo: { disponivel: false, versao: null } },
    { caminho: '/agentes-da-catraca', corpo: agentes },
    { caminho: '/configuracoes/contratos', corpo: contratos },
  ],
} satisfies FixtureDeTela;

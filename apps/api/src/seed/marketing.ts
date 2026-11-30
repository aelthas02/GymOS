import { RepositorioDeAlunos, RepositorioDePlanos } from '../modules/alunos/application/portas';
import { RepositorioDeAulas } from '../modules/aulas/application/portas';
import { instanteEmSaoPaulo } from '../modules/aulas/domain/aula';
import { RepositorioDeModulos } from '../modules/autenticacao/application/portas';
import { RepositorioDeLeads } from '../modules/leads/application/portas';
import { Artes } from '../modules/marketing/application/artes';
import {
  type DadosDoModelo,
  RepositorioDeConfiguracaoDoMarketing,
  RepositorioDeContatosDoMarketing,
  RepositorioDeEnvios,
  RepositorioDeGrupos,
  RepositorioDeModelos,
  RepositorioDePublicacoes,
} from '../modules/marketing/application/portas';
import type { DadosDoGrupo } from '../modules/marketing/domain/grupo';
import {
  type CanalDePublicacao,
  type EntregaDaPublicacao,
  FORMATOS_DO_CANAL,
  type ModeloDeArte,
  type SituacaoDaPublicacao,
} from '../modules/marketing/domain/publicacao';
import type { ConfiguracaoDoMarketing } from '../modules/marketing/domain/regras';
import type { DataCivil } from '../modules/platform/domain/relogio';
import { ALUNOS_DO_SEED } from './alunos';
import type { ModuloDeSeed } from './modulo-de-seed';

/** MktConfig.html. */
export const CONFIGURACAO_DO_SEED: ConfiguracaoDoMarketing = {
  regras: {
    horarioInicio: '08:00',
    horarioFim: '20:00',
    limitePorSemana: 2,
    incluirSair: true,
    precisaAprovacao: true,
    hashtags: '#academiaritmo #treino',
    assinatura: 'Equipe Ritmo',
  },
  identidade: {
    usarLogo: true,
    usarCores: true,
    fonteDosTitulos: 'inter_bold',
    rodape: '@academiaritmo',
  },
};

/** Os cinco modelos de MktMensagens.html, com o uso da tela. */
export const MODELOS_DO_SEED: readonly (DadosDoModelo & { usos: number })[] = [
  {
    nome: 'Lembrete de vencimento',
    tipo: 'cobranca',
    texto:
      'Oi, {nome}! Seu plano {plano} vence em {vencimento}. Quer renovar agora? É só responder aqui. 💪',
    publico: { tipo: 'vencem_em', dias: 3 },
    usos: 38,
  },
  {
    nome: 'Boas-vindas',
    tipo: 'relacionamento',
    texto: 'Oi, {nome}! Que bom ter você com a gente. Qualquer dúvida, é só chamar.',
    publico: { tipo: 'novos_alunos', dias: 30 },
    usos: 20,
  },
  {
    nome: 'Aluno sumido',
    tipo: 'retencao',
    texto: 'Oi, {nome}! Sentimos sua falta por aqui. Vamos voltar a treinar esta semana?',
    publico: { tipo: 'sem_vir', dias: 15 },
    usos: 12,
  },
  {
    nome: 'Aniversário',
    tipo: 'relacionamento',
    texto: 'Parabéns, {nome}! A equipe deseja um ótimo dia e muitos treinos pela frente. 🎉',
    publico: { tipo: 'aniversariantes', dias: null },
    usos: 31,
  },
  {
    nome: 'Aula experimental',
    tipo: 'vendas',
    texto: 'Oi, {nome}! Quer marcar a sua aula experimental? Responda com o melhor horário.',
    publico: { tipo: 'leads', dias: null },
    usos: 9,
  },
];

interface GrupoDoSeed extends Omit<DadosDoGrupo, 'origemId'> {
  /** Nome do plano ou da aula. */
  origemNome?: string;
  /** Horas antes das 09:00 do dia de referência. */
  ultimaMensagemHaHoras: number;
}

/** Os grupos de MktGrupos.html; os membros saem dos alunos do seed (a tela mostra números maiores). */
export const GRUPOS_DO_SEED: readonly GrupoDoSeed[] = [
  grupo('Turma manhã (musculação)', 'aviso_geral', 'plano', 'Mensal', 2),
  grupo('Turma CrossFit 6h30', 'aula', 'aula', 'CrossFit', 24),
  grupo('Turma Pilates', 'aula', 'aula', 'Pilates', 72),
  grupo('Aviso geral Academia Ritmo', 'aviso_geral', 'manual', undefined, 168),
  grupo('Equipe interna', 'equipe', 'manual', undefined, 1),
];

function grupo(
  nome: string,
  tipo: DadosDoGrupo['tipo'],
  origem: DadosDoGrupo['origem'],
  origemNome: string | undefined,
  ultimaMensagemHaHoras: number,
): GrupoDoSeed {
  return {
    nome,
    tipo,
    origem,
    ...(origemNome ? { origemNome } : {}),
    // Sem convite automático no seed: com o relógio real, a rotina mandaria convites sozinha.
    convidarNovos: false,
    soAdministradores: true,
    ultimaMensagemHaHoras,
  };
}

interface PublicacaoDoSeed {
  titulo: string;
  texto: string;
  modeloDeArte: ModeloDeArte;
  canais: CanalDePublicacao[];
  dia: string;
  horario: string;
  situacao: Extract<SituacaoDaPublicacao, 'publicada' | 'agendada' | 'aguardando_aprovacao'>;
  alcance?: number;
  cliques?: number;
}

/** Resultados do mês (MktResultados.html) e a agenda da semana de 16 a 22/11. */
export const PUBLICACOES_DO_SEED: readonly PublicacaoDoSeed[] = [
  publicacao('Promoção do mês', 'Plano anual em até 9x', 'promocao_do_mes', ['instagram'], '03', {
    alcance: 12_400,
    cliques: 412,
  }),
  publicacao('Aula experimental', 'Venha conhecer a academia', 'aula_nova', ['instagram'], '06', {
    alcance: 8_100,
    cliques: 286,
  }),
  publicacao('Aviso de horário', 'Sábado das 8h às 12h', 'aviso_de_horario', ['whatsapp'], '12', {
    alcance: 312,
    cliques: 188,
  }),
  publicacao('Plano anual', 'Em 9x no cartão', 'promocao_do_mes', ['facebook'], '14', {
    alcance: 5_700,
    cliques: 97,
  }),
  publicacao('Aula nova', 'Funcional às 19h', 'aula_nova', ['instagram'], '17', {
    alcance: 1_900,
    cliques: 64,
  }),
  {
    titulo: 'Plano anual com 20% de desconto',
    texto: 'Em 9x no cartão',
    modeloDeArte: 'promocao_do_mes',
    canais: ['instagram', 'facebook', 'whatsapp'],
    dia: '19',
    horario: '18:00',
    situacao: 'agendada',
  },
  {
    titulo: 'Aviso sábado',
    texto: 'Neste sábado, das 8h às 12h',
    modeloDeArte: 'aviso_de_horario',
    canais: ['whatsapp'],
    dia: '21',
    horario: '08:00',
    situacao: 'aguardando_aprovacao',
  },
];

function publicacao(
  titulo: string,
  texto: string,
  modeloDeArte: ModeloDeArte,
  canais: CanalDePublicacao[],
  dia: string,
  metricas: { alcance: number; cliques: number },
): PublicacaoDoSeed {
  return {
    titulo,
    texto,
    modeloDeArte,
    canais,
    dia,
    horario: '10:00',
    situacao: 'publicada',
    ...metricas,
  };
}

/** Contatos que chegaram pelas publicações; os telefones não são de nenhum aluno nem de outro lead. */
const CONTATOS_DO_SEED = [
  { nome: 'Vitor Salles', telefone: '11900000201', publicacao: 'Promoção do mês', converte: true },
  { nome: 'Aline Barros', telefone: '11900000202', publicacao: 'Promoção do mês', converte: false },
  { nome: 'Rodrigo Faria', telefone: '11900000203', publicacao: 'Plano anual', converte: false },
] as const;

/** O aluno em que o primeiro contato se transformou. */
const ALUNO_CONVERTIDO = 'Marina Costa';

const instante = (dia: string, horario: string): Date =>
  instanteEmSaoPaulo(`2026-11-${dia}` as DataCivil, horario);

function entregas(dados: PublicacaoDoSeed, quando: Date): EntregaDaPublicacao[] {
  // As métricas ficam na primeira entrega de cada canal.
  return dados.canais.flatMap((canal) =>
    FORMATOS_DO_CANAL[canal].map((formato, indice) => ({
      canal,
      formato,
      idExterno: `seed_${canal}_${formato}_${dados.dia}`,
      erro: null,
      alcance: indice === 0 ? (dados.alcance ?? 0) : 0,
      cliques: indice === 0 ? (dados.cliques ?? 0) : 0,
      metricasEm: quando.toISOString(),
    })),
  );
}

/**
 * Liga o módulo extra `marketing` na Ritmo e cria a configuração, os modelos de mensagem, os grupos,
 * as publicações e os contatos das telas. Idempotente: acha cada item pelo nome ou título. As artes
 * vão para o `Armazenamento` (com o fake, só existem no processo do seed). Dia de referência:
 * 19/11/2026.
 */
export const seedDoMarketing: ModuloDeSeed = {
  nome: 'marketing',
  dependeDe: ['funcionarios', 'alunos', 'aulas', 'leads'],
  async executar(app, contexto) {
    const modulos = app.get(RepositorioDeModulos);
    const configuracao = app.get(RepositorioDeConfiguracaoDoMarketing);
    const modelos = app.get(RepositorioDeModelos);
    const grupos = app.get(RepositorioDeGrupos);
    const publicacoes = app.get(RepositorioDePublicacoes);
    const envios = app.get(RepositorioDeEnvios);
    const contatos = app.get(RepositorioDeContatosDoMarketing);
    const leads = app.get(RepositorioDeLeads);
    const alunos = app.get(RepositorioDeAlunos);
    const planos = app.get(RepositorioDePlanos);
    const aulas = app.get(RepositorioDeAulas);
    const artes = app.get(Artes);
    await contexto.noTenant(async () => {
      if ((await modulos.sobrescritas()).marketing === undefined) {
        await modulos.sobrescrever('marketing', true);
      }
      // A primeira execução é a que ainda não tem modelos: depois, não sobrescreve ajustes à mão.
      const primeiraVez = (await modelos.listar()).length === 0;
      if (primeiraVez) {
        await configuracao.salvar(CONFIGURACAO_DO_SEED);
      }
      for (const { usos, ...dados } of MODELOS_DO_SEED) {
        if (!(await modelos.porNome(dados.nome))) {
          await modelos.criar(dados, instante('01', '09:00'), usos);
        }
      }

      const idDoAluno = new Map<string, string>();
      for (const { nome, cpf } of ALUNOS_DO_SEED) {
        const id = await alunos.idPorCpf(cpf);
        if (id) {
          idDoAluno.set(nome, id);
        }
      }
      for (const { origemNome, ultimaMensagemHaHoras, ...dados } of GRUPOS_DO_SEED) {
        if (await grupos.porNome(dados.nome)) {
          continue;
        }
        const origemId =
          dados.origem === 'plano'
            ? ((await planos.porNome(origemNome ?? ''))?.id ?? null)
            : dados.origem === 'aula'
              ? ((await aulas.porNome(origemNome ?? ''))?.id ?? null)
              : null;
        const criado = await grupos.criar({ ...dados, origemId }, instante('01', '09:00'));
        await grupos.atualizar(criado.id, {
          ultimaMensagemEm: new Date(
            instante('19', '09:00').getTime() - ultimaMensagemHaHoras * 3_600_000,
          ),
        });
        if (dados.tipo !== 'equipe') {
          await grupos.definirMembros(
            criado.id,
            [...idDoAluno.values()],
            'membro',
            instante('01', '09:00'),
          );
        }
      }

      const idDaPublicacao = new Map(
        (await publicacoes.listar({}, { limite: 100 })).itens.map((p) => [p.titulo, p.id]),
      );
      for (const dados of PUBLICACOES_DO_SEED) {
        if (idDaPublicacao.has(dados.titulo)) {
          continue;
        }
        const quando = instante(dados.dia, dados.horario);
        const publicada = dados.situacao === 'publicada';
        const aguardando = dados.situacao === 'aguardando_aprovacao';
        const arte = {
          modeloDeArte: dados.modeloDeArte,
          titulo: dados.titulo,
          texto: dados.texto,
          imagemChave: null,
          usarIdentidade: true,
        };
        const criada = await publicacoes.criar({
          ...arte,
          ...(await artes.gerar(arte, CONFIGURACAO_DO_SEED.identidade)),
          legenda: `${dados.titulo}. ${dados.texto}.`,
          legendas: {},
          canais: dados.canais,
          situacao: dados.situacao,
          agendadaPara: publicada ? null : quando,
          publicadaEm: publicada ? quando : null,
          enviadaParaAprovacaoEm: aguardando ? instante('18', '17:00') : null,
          aprovadaPor: null,
          aprovadaEm: aguardando ? null : instante(dados.dia, '09:00'),
          entregas: publicada ? entregas(dados, quando) : [],
          criadaPor: null,
          criadoEm: instante('01', '09:00'),
        });
        idDaPublicacao.set(dados.titulo, criada.id);
      }

      // "Lembrete · WhatsApp" na sexta da agenda.
      if (primeiraVez) {
        const lembrete = MODELOS_DO_SEED[0] as (typeof MODELOS_DO_SEED)[number];
        await envios.criar({
          nome: lembrete.nome,
          origem: 'campanha',
          modeloId: (await modelos.porNome(lembrete.nome))?.id ?? null,
          grupoId: null,
          alvo: { tipo: 'publico', publico: lembrete.publico },
          texto: lembrete.texto,
          canal: 'whatsapp',
          situacao: 'agendado',
          agendadoPara: instante('20', '09:00'),
          criadoPor: null,
          criadoEm: instante('19', '09:00'),
        });
      }

      for (const contato of CONTATOS_DO_SEED) {
        if ((await leads.porTelefone(contato.telefone)).length > 0) {
          continue;
        }
        const registradoEm = instante('15', '11:00');
        const lead = await leads.criar({
          nome: contato.nome,
          telefone: contato.telefone,
          origem: 'marketing',
          interesse: 'Planos e preços',
          criadoEm: registradoEm,
        });
        const alunoId = contato.converte ? idDoAluno.get(ALUNO_CONVERTIDO) : undefined;
        await leads.atualizar(lead.id, {
          situacao: alunoId ? 'convertido' : 'respondido',
          respondidoEm: instante('15', '12:00'),
          ...(alunoId ? { convertidoEm: instante('16', '10:00'), alunoId } : {}),
        });
        await contatos.registrar({
          leadId: lead.id,
          publicacaoId: idDaPublicacao.get(contato.publicacao) ?? null,
          canal: contato.publicacao === 'Plano anual' ? 'facebook' : 'instagram',
          registradoEm,
        });
      }
    });
  },
};

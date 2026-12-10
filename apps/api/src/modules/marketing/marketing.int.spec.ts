import type { INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  RepositorioDeAlunos,
  RepositorioDeContratos,
  RepositorioDePlanos,
} from '../alunos/application/portas';
import { AlunosModule } from '../alunos/alunos.module';
import { RepositorioDeModulos } from '../autenticacao/application/portas';
import { AvisosModule } from '../avisos/avisos.module';
import { ConexoesMeta } from '../integracoes/application/conexoes-meta';
import { Mensageria } from '../integracoes/application/mensageria';
import { TransporteDeWhatsappFake } from '../integracoes/infra/whatsapp.fake';
import { IntegracoesModule } from '../integracoes/integracoes.module';
import { RepositorioDeLeads } from '../leads/application/portas';
import { RepositorioDeTenants } from '../platform/application/portas';
import { Consentimentos } from '../platform/application/protecao-de-dados';
import { type DataCivil, Relogio } from '../platform/domain/relogio';
import { ExecutorDeTenant } from '../platform/infra/contexto/executor-de-tenant';
import { ProtecaoDeDadosModule } from '../platform/protecao-de-dados.module';
import { usarBancoDeTeste } from '../platform/testing/banco-de-teste';
import { criarModuloDeEventos } from '../platform/testing/eventos-de-teste';
import { criarTenant, criarUnidade } from '../platform/testing/fabricas';
import { usarRedisDeTeste } from '../platform/testing/redis-de-teste';
import { ConfiguracoesDoMarketing } from './application/configuracoes';
import { EnviosDeMarketing } from './application/envios';
import { ModelosDeMensagem } from './application/modelos';
import { Publicacoes } from './application/publicacoes';
import { PublicosDoMarketing } from './application/publicos';
import { ResultadosDoMarketing } from './application/resultados';
import type { Publico } from './domain/publico';
import { RotinaDoMarketing } from './infra/adapters';
import { RedesSociaisFake } from './infra/redes-sociais.fake';
import { MarketingModule } from './marketing.module';

// O que no T31a depende do banco e manda coisa para fora: o critério de aceite (arte → aprovação →
// publicação → métricas) e os casos do ticket de horário, limite semanal, consentimento e leads.
describe('Marketing (aprovação, regras de envio, públicos e resultados)', () => {
  const banco = usarBancoDeTeste();
  const redis = usarRedisDeTeste();
  let app: INestApplicationContext;
  let tenantId: string;
  const executor = { usuarioId: randomUUID() };
  // Quarta-feira, 18/11/2026. A semana vai de 16 a 22; a seguinte começa em 23.
  const em = (hora: string, dia = '18'): Date => new Date(`2026-11-${dia}T${hora}:00-03:00`);
  let agora = em('10:00');
  const alunos: Record<string, string> = {};

  const noTenant = <T>(corpo: () => Promise<T>): Promise<T> =>
    app.get(ExecutorDeTenant).runAsTenant(tenantId, corpo);
  const whatsapp = () => app.get(TransporteDeWhatsappFake);
  const rotina = () => app.get(RotinaDoMarketing).executar();
  const vencemEm3: Publico = { tipo: 'vencem_em', dias: 3 };

  const campanha = (agendarPara?: Date) =>
    noTenant(() =>
      app.get(EnviosDeMarketing).criarCampanha(executor, {
        texto: 'Oi, {nome}! Seu plano {plano} vence em {vencimento}.',
        publico: vencemEm3,
        canal: 'whatsapp',
        ...(agendarPara ? { agendarPara } : {}),
      }),
    );
  const envio = (id: string) => noTenant(() => app.get(EnviosDeMarketing).obter(id));

  beforeAll(async () => {
    app = await criarModuloDeEventos(banco, redis, {}, [
      ProtecaoDeDadosModule,
      IntegracoesModule,
      AlunosModule,
      AvisosModule,
      MarketingModule,
    ]);
    vi.spyOn(app.get(Relogio), 'agora').mockImplementation(() => new Date(agora));
    const conexao = await banco.conectarComoApp();
    const criado = await criarTenant(conexao);
    await criarUnidade(conexao, criado.id, 'Centro');
    tenantId = (await app.get(RepositorioDeTenants).porSlug(criado.slug))?.id ?? '';

    await noTenant(async () => {
      await app.get(RepositorioDeModulos).sobrescrever('marketing', true);
      const conexoes = app.get(ConexoesMeta);
      for (const canal of ['instagram', 'facebook', 'whatsapp'] as const) {
        const { urlDoFluxo } = await conexoes.iniciar(canal, 'http://localhost/configuracoes');
        const state = new URL(urlDoFluxo).searchParams.get('state') ?? '';
        await conexoes.concluirPeloRetorno(canal, 'codigo-ok', state, executor);
      }
      const plano = await app.get(RepositorioDePlanos).criar({
        nome: 'Trimestral',
        valorTotalCentavos: 29700,
        duracaoMeses: 3,
        parcelas: 3,
        formaDeCobranca: 'cartao_ou_pix',
        modalidades: ['Musculação'],
        acessosPorSemana: null,
        renovacaoAutomatica: true,
        ativo: true,
      });
      const repositorio = app.get(RepositorioDeAlunos);
      const unidadeId = await repositorio.unidadePadrao();
      // Nome, próximo vencimento, atraso e aceite de marketing.
      const fixture: [string, string | null, string | null, boolean][] = [
        ['Dois', '2026-11-20', null, true],
        ['Tres', '2026-11-21', null, true],
        ['Quatro', '2026-11-22', null, true],
        ['Sete', '2026-11-25', null, true],
        ['Vencido', null, '2026-11-15', true],
        ['SemAceite', '2026-11-20', null, false],
      ];
      for (const [indice, [nome, proximo, atraso, aceitou]] of fixture.entries()) {
        const { id } = await repositorio.criar({
          nome,
          cpf: [
            '52998224725',
            '11144477735',
            '39053344705',
            '15350946056',
            '86288366757',
            '71428793860',
          ][indice] as string,
          telefone: `1197000000${indice}`,
          email: null,
          dataNascimento: null,
          professorId: null,
          objetivos: null,
          restricoes: null,
          leadId: null,
          unidadeId,
        });
        alunos[nome] = id;
        await app.get(RepositorioDeContratos).criar({
          alunoId: id,
          planoId: plano.id,
          estado: atraso ? 'tolerancia' : 'ativo',
          inicio: '2026-10-01' as DataCivil,
          fim: '2026-12-31' as DataCivil,
          valorTotalCentavos: 29700,
          parcelas: 3,
          vencimentoEmAtraso: atraso as DataCivil | null,
          proximoVencimento: proximo as DataCivil | null,
          encerradoEm: null,
          motivoDoEncerramento: null,
          trancadoDesde: null,
          trancadoAte: null,
        });
        if (aceitou) {
          await app.get(Consentimentos).registrar({
            alunoId: id,
            finalidade: 'marketing',
            decisao: 'aceite',
            origem: 'teste',
          });
        }
      }
    });
  });

  beforeEach(() => {
    agora = em('10:00');
    whatsapp().enviadas.length = 0;
  });

  it('"Vencem em 3 dias" traz só quem vence em até 3 dias e aceitou marketing', async () => {
    const publico = await noTenant(() => app.get(PublicosDoMarketing).resolver(vencemEm3));

    expect(publico.comAceite.sort()).toEqual([alunos['Dois'], alunos['Tres']].sort());
    expect(publico.semConsentimento).toBe(1);

    // Quem não aceitou continua recebendo a mensagem transacional (cobrança).
    const cobranca = await noTenant(() =>
      app.get(Mensageria).enviar({
        alunoId: alunos['SemAceite'] as string,
        finalidade: 'transacional',
        modelo: 'Pague aqui: {link}',
      }),
    );
    expect(cobranca.enviada).toBe(true);
  });

  it('{link} num modelo de marketing é recusado', async () => {
    await expect(
      noTenant(() =>
        app.get(ModelosDeMensagem).criar(executor, {
          nome: 'Com link',
          tipo: 'cobranca',
          texto: 'Pague em {link}',
          publico: vencemEm3,
        }),
      ),
    ).rejects.toThrow('{link} não pode ser usada em mensagens de marketing');
  });

  it('às 21h agenda para as 08h do dia seguinte; o limite semanal zera na segunda', async () => {
    await noTenant(async () => {
      const config = await app.get(ConfiguracoesDoMarketing).obter();
      await app.get(ConfiguracoesDoMarketing).salvar(executor, {
        ...config,
        regras: { ...config.regras, assinatura: 'Equipe Ritmo' },
      });
    });
    agora = em('21:00', '17');
    const primeiro = await campanha();
    expect(primeiro.agendadoPara).toEqual(em('08:00'));
    await rotina();
    expect(whatsapp().enviadas).toHaveLength(0);

    agora = em('08:00');
    await rotina();
    expect(await envio(primeiro.id)).toMatchObject({
      situacao: 'enviado',
      semConsentimento: 1,
      destinatarios: { enviada: 2 },
    });
    expect(whatsapp().enviadas.map((m) => m.texto)).toContainEqual(
      'Oi, Dois! Seu plano Trimestral vence em 20/11/2026.\n\nEquipe Ritmo\n\nResponda SAIR para não receber mais.',
    );

    const segundo = await campanha();
    await rotina();
    expect((await envio(segundo.id)).destinatarios.enviada).toBe(2);

    const terceiro = await campanha();
    await rotina();
    expect((await envio(terceiro.id)).destinatarios).toMatchObject({
      enviada: 0,
      limite_semanal: 2,
    });
    expect(whatsapp().enviadas).toHaveLength(4);

    // Segunda-feira, 23/11: elegível de novo (os vencimentos da fixture já passaram, então o aviso
    // agora vai para um grupo fixo de alunos).
    agora = em('09:00', '23');
    const naSegunda = await noTenant(() =>
      app.get(EnviosDeMarketing).enfileirar({
        nome: 'Segunda',
        origem: 'campanha',
        texto: 'Boa semana, {nome}!',
        alvo: { tipo: 'alunos', alunoIds: [alunos['Dois'] as string] },
        canal: 'whatsapp',
        criadoPor: null,
      }),
    );
    await rotina();
    expect((await envio(naSegunda.id)).destinatarios.enviada).toBe(1);
  });

  it('arte → aprovação do gerente → publicação → métricas → contato convertido', async () => {
    const publicacoes = app.get(Publicacoes);
    const redes = app.get(RedesSociaisFake);
    const criada = await noTenant(() =>
      publicacoes.criar(executor, {
        modeloDeArte: 'promocao_do_mes',
        titulo: 'Plano anual com 20% de desconto',
        texto: 'Em 9x no cartão',
        legenda: 'Comece o ano treinando!',
        legendas: {},
        canais: ['instagram', 'facebook'],
        imagemChave: null,
        usarIdentidade: true,
      }),
    );

    const pedida = await noTenant(() =>
      publicacoes.pedirPublicacao(executor, criada.id, em('18:00')),
    );
    expect(pedida.situacao).toBe('aguardando_aprovacao');
    // Passada a hora marcada, sem o gerente nada sai.
    agora = em('19:00');
    await rotina();
    expect(redes.publicadas).toHaveLength(0);

    const aprovada = await noTenant(() => publicacoes.aprovar(executor, criada.id));
    expect(aprovada.situacao).toBe('publicada');
    expect(redes.publicadas.map((p) => `${p.canal}:${p.formato}`)).toEqual([
      'instagram:feed',
      'instagram:stories',
      'facebook:feed',
    ]);

    await app.get(RotinaDoMarketing).atualizarMetricas();
    const contato = await noTenant(() =>
      app.get(ResultadosDoMarketing).registrarContato(executor, {
        nome: 'Marina Teles',
        telefone: '11900000999',
        publicacaoId: criada.id,
        canal: 'instagram',
      }),
    );
    expect(contato.origem).toBe('marketing');
    const antes = await noTenant(() => app.get(ResultadosDoMarketing).doMes('2026-11'));
    expect(antes).toMatchObject({ publicacoes: 1, novosContatos: 1, viraramAlunos: 0 });
    expect(antes.alcanceTotal).toBeGreaterThan(0);
    expect(antes.linhas.find((l) => l.canal === 'instagram')?.novosContatos).toBe(1);

    await noTenant(() =>
      app.get(RepositorioDeLeads).atualizar(contato.id, {
        situacao: 'convertido',
        convertidoEm: agora,
        alunoId: alunos['Sete'] as string,
      }),
    );
    const depois = await noTenant(() => app.get(ResultadosDoMarketing).doMes('2026-11'));
    expect(depois.viraramAlunos).toBe(1);
  });
});

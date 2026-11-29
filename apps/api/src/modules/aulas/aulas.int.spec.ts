import type { INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AcessoModule } from '../acesso/acesso.module';
import { AlunosModule } from '../alunos/alunos.module';
import { AvisosModule } from '../avisos/avisos.module';
import { FuncionariosModule } from '../funcionarios/funcionarios.module';
import { RepositorioDeTenants } from '../platform/application/portas';
import { type DataCivil, Relogio } from '../platform/domain/relogio';
import { ContextoDoTenant } from '../platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../platform/infra/contexto/executor-de-tenant';
import { ProtecaoDeDadosModule } from '../platform/protecao-de-dados.module';
import { usarBancoDeTeste } from '../platform/testing/banco-de-teste';
import { criarModuloDeEventos } from '../platform/testing/eventos-de-teste';
import { criarTenant } from '../platform/testing/fabricas';
import { usarRedisDeTeste } from '../platform/testing/redis-de-teste';
import { AlunosDasAulas, RepositorioDeAulas, RepositorioDeReservas } from './application/portas';
import { Reservas } from './application/reservas';
import { AulasModule } from './aulas.module';
import type { Aula } from './domain/aula';

// Os casos do T28 que dependem do banco: vagas sob concorrência, fila com prazo, faltas e bloqueio,
// antecedência, lembrete e plano. Quinta-feira, 19/11/2026, com a aula às 18:00 de São Paulo.
describe('Aulas (reservas, fila, faltas e corridas)', () => {
  const banco = usarBancoDeTeste();
  const redis = usarRedisDeTeste();
  let app: INestApplicationContext;
  let tenantId: string;
  const em = (hora: string, dia = '19'): Date => new Date(`2026-11-${dia}T${hora}:00-03:00`);
  let agora = em('10:00');
  const HOJE = '2026-11-19' as DataCivil;
  const SEM_PLANO = randomUUID();

  const noTenant = <T>(corpo: () => Promise<T>): Promise<T> =>
    app.get(ExecutorDeTenant).runAsTenant(tenantId, corpo);

  beforeAll(async () => {
    app = await criarModuloDeEventos(banco, redis, {}, [
      ProtecaoDeDadosModule,
      AlunosModule,
      FuncionariosModule,
      AvisosModule,
      AcessoModule,
      AulasModule,
    ]);
    vi.spyOn(app.get(Relogio), 'agora').mockImplementation(() => new Date(agora));
    vi.spyOn(app.get(AlunosDasAulas), 'contexto').mockImplementation(async (id) => ({
      nome: 'Aluno do teste',
      podeFrequentar: true,
      modalidadesDoPlano: id === SEM_PLANO ? ['Musculação'] : ['Aulas'],
    }));
    const criado = await criarTenant(await banco.conectarComoApp());
    tenantId = (await app.get(RepositorioDeTenants).porSlug(criado.slug))?.id ?? '';
  });

  beforeEach(() => {
    agora = em('10:00');
  });

  const novaAula = (vagas: number, horario = '18:00', notificar = true): Promise<Aula> =>
    noTenant(() =>
      app.get(RepositorioDeAulas).criar({
        nome: `Aula ${randomUUID().slice(0, 8)}`,
        modalidade: 'coletiva',
        professorId: null,
        dias: [1, 2, 3, 4, 5, 6, 7],
        horario,
        duracaoMinutos: 50,
        vagas,
        exigirReserva: true,
        listaDeEspera: true,
        notificar,
        notificarMinutosAntes: 15,
        cor: 'azul',
        criadoEm: em('08:00', '01'),
      }),
    );

  const reservar = (aula: Aula, alunoId: string = randomUUID(), data: DataCivil = HOJE) =>
    noTenant(() => app.get(Reservas).reservar({ aulaId: aula.id, data, alunoId, origem: 'app' }));

  const cancelar = (id: string, alunoId: string) =>
    noTenant(() => app.get(Reservas).cancelar(id, { tipo: 'aluno', alunoId }));

  const situacao = (id: string) =>
    noTenant(async () => (await app.get(RepositorioDeReservas).porId(id))?.situacao);

  const lembretes = (reservaId: string) =>
    noTenant(() =>
      app
        .get(ContextoDoTenant)
        .cliente()
        .avisoAgendado.findMany({
          where: { chave: `aula:${reservaId}`, estado: 'pendente' },
          select: { quando: true },
        }),
    );

  it('duas reservas na última vaga: uma reservada, a outra na fila em 1º', async () => {
    const aula = await novaAula(2);
    await reservar(aula);

    const resultados = await Promise.all([reservar(aula), reservar(aula)]);

    expect(resultados.map((r) => r.situacao).sort()).toEqual(['na_fila', 'reservada']);
    expect(resultados.find((r) => r.situacao === 'na_fila')?.posicaoNaFila).toBe(1);
  });

  it('cancelamento junto de reserva nova: a vaga vai para o 1º da fila, nunca para os dois', async () => {
    const aula = await novaAula(1);
    const [dono, primeiro, novato] = [randomUUID(), randomUUID(), randomUUID()];
    const ocupada = await reservar(aula, dono);
    const naFila = await reservar(aula, primeiro);

    const [, nova] = await Promise.all([cancelar(ocupada.id, dono), reservar(aula, novato)]);

    expect(await situacao(naFila.id)).toBe('aguardando_confirmacao');
    // Atendida antes ou depois do cancelamento, a reserva nova não pega a vaga.
    expect(nova.situacao).toBe('na_fila');
    expect(await situacao(nova.id)).toBe('na_fila');
  });

  it('sem confirmar em 15 min, a vaga passa para o 2º da fila', async () => {
    const aula = await novaAula(1);
    const dono = randomUUID();
    const ocupada = await reservar(aula, dono);
    const primeiro = await reservar(aula);
    const segundo = await reservar(aula);
    await cancelar(ocupada.id, dono);

    agora = em('10:15');
    await noTenant(() => app.get(Reservas).expirarConfirmacoes());

    expect(await situacao(primeiro.id)).toBe('cancelada');
    expect(await situacao(segundo.id)).toBe('aguardando_confirmacao');
  });

  it('cancelar às 2h exatas não gera falta; 1h59 antes gera, e 3 faltas bloqueiam 7 dias', async () => {
    const aluno = randomUUID();
    const noPrazo = await reservar(await novaAula(5), aluno);
    agora = em('16:00');
    expect(await cancelar(noPrazo.id, aluno)).toEqual({ geraFalta: false });

    for (let falta = 0; falta < 3; falta += 1) {
      agora = em('10:00');
      const reserva = await reservar(await novaAula(5), aluno);
      agora = em('16:01');
      expect(await cancelar(reserva.id, aluno)).toEqual({ geraFalta: true });
    }

    const outra = await novaAula(5);
    agora = em('17:00', '25');
    await expect(reservar(outra, aluno, '2026-11-26' as DataCivil)).rejects.toMatchObject({
      motivo: 'aluno_bloqueado',
    });
    agora = em('17:00', '26');
    await expect(reservar(outra, aluno, '2026-11-27' as DataCivil)).resolves.toMatchObject({
      situacao: 'reservada',
    });
  });

  it('recusa além de 7 dias e o plano que não inclui a modalidade', async () => {
    const aula = await novaAula(5);

    await expect(reservar(aula, randomUUID(), '2026-11-26' as DataCivil)).resolves.toBeDefined();
    await expect(reservar(aula, randomUUID(), '2026-11-27' as DataCivil)).rejects.toMatchObject({
      motivo: 'fora_da_antecedencia',
    });
    await expect(reservar(aula, SEM_PLANO)).rejects.toMatchObject({
      motivo: 'modalidade_fora_do_plano',
    });
  });

  it('agenda o lembrete 15 min antes em São Paulo; aula sem notificação não agenda', async () => {
    const comLembrete = await reservar(await novaAula(5));
    const semLembrete = await reservar(await novaAula(5, '18:00', false));

    expect(await lembretes(comLembrete.id)).toEqual([{ quando: new Date('2026-11-19T20:45:00Z') }]);
    expect(await lembretes(semLembrete.id)).toEqual([]);
  });

  it('a catraca marca presença e o fechamento dá falta a quem não veio', async () => {
    const aula = await novaAula(5, '07:00');
    agora = em('06:00');
    const veio = randomUUID();
    const presente = await reservar(aula, veio);
    const ausente = await reservar(aula);

    await noTenant(() => app.get(Reservas).presencaPelaCatraca(veio, em('06:50')));
    agora = em('07:20');
    await noTenant(() => app.get(Reservas).fecharPresencas());

    expect(await situacao(presente.id)).toBe('presente');
    expect(await situacao(ausente.id)).toBe('falta');
  });
});

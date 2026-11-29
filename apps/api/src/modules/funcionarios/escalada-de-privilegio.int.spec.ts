import type { INestApplication } from '@nestjs/common';
import type { Client } from 'pg';
import request from 'supertest';
import { type ChaveDoTipoPadrao, TIPOS_PADRAO } from '../autenticacao/domain/tipos-de-acesso';
import { criarTiposPadrao, criarUsuario } from '../autenticacao/testing/fabricas';
import { tokenDeAcesso } from '../autenticacao/testing/sessao';
import { EventosModule } from '../platform/eventos.module';
import { criarAppDeTeste } from '../platform/testing/app-de-teste';
import { usarBancoDeTeste } from '../platform/testing/banco-de-teste';
import { comTenant, criarTenant, type TenantCriado } from '../platform/testing/fabricas';
import { FuncionariosModule } from './funcionarios.module';

const SENHA = 'senha-forte-123';

describe('escalada de privilégio ao conceder acesso (HTTP)', () => {
  const banco = usarBancoDeTeste();
  let app: INestApplication;
  let conexao: Client;
  let academia: TenantCriado;
  let tipos: Record<ChaveDoTipoPadrao, string>;
  let admin: string;
  let gerente: string;

  const comoUsuario = (usuarioId: string) => {
    const token = tokenDeAcesso(app, {
      publico: 'staff',
      sujeitoId: usuarioId,
      tenantId: academia.id,
    });
    const chamar = (metodo: 'post' | 'put' | 'delete', caminho: string, corpo: object = {}) =>
      request(app.getHttpServer())
        [metodo](`/api/${caminho}`)
        .set('Host', `${academia.slug}.localhost:3000`)
        .set('Authorization', `Bearer ${token}`)
        .send(corpo);
    return {
      post: (caminho: string, corpo?: object) => chamar('post', caminho, corpo),
      put: (caminho: string, corpo: object) => chamar('put', caminho, corpo),
      delete: (caminho: string) => chamar('delete', caminho),
    };
  };
  const pessoa = (email: string, chave: ChaveDoTipoPadrao) => ({
    nome: 'Pessoa de Teste',
    cargo: 'professor',
    email,
    tipoDeAcessoId: tipos[chave],
  });
  const consultar = <T extends object>(sql: string, valores: unknown[] = []) =>
    comTenant(conexao, academia.id, async () => (await conexao.query<T>(sql, valores)).rows);
  const tentativasNegadas = () =>
    consultar<{ detalhe: string; sensivel: boolean }>(
      "SELECT detalhe, sensivel FROM atividade WHERE acao = 'tentativa-negada'",
    );

  /**
   * Sobrepõe as requisições de verdade: segura a auditoria, que elas só gravam depois de contar os
   * Administradores, até as duas estarem paradas num bloqueio do banco.
   */
  const aoMesmoTempo = async <T>(disparar: () => PromiseLike<T>[]): Promise<T[]> => {
    const trava = await banco.conectarComoMigrador();
    await trava.query('BEGIN');
    await trava.query('LOCK TABLE atividade IN EXCLUSIVE MODE');
    const respostas = Promise.all(disparar());
    await vi.waitFor(
      async () => {
        const { rows } = await conexao.query<{ paradas: number }>(
          'SELECT count(*)::int AS paradas FROM pg_stat_activity ' +
            "WHERE datname = current_database() AND wait_event_type = 'Lock'",
        );
        expect(rows[0]?.paradas).toBe(2);
      },
      { timeout: 5_000, interval: 50 },
    );
    await trava.query('COMMIT');
    return respostas;
  };

  beforeAll(async () => {
    app = await criarAppDeTeste(banco, {}, { modulos: [EventosModule, FuncionariosModule] });
    conexao = await banco.conectarComoApp();
    academia = await criarTenant(conexao);
    tipos = await criarTiposPadrao(conexao, academia.id);
    const usuario = (chave: ChaveDoTipoPadrao) =>
      criarUsuario(conexao, academia.id, { chave, email: `${chave}@a.com`, senha: SENHA });
    admin = await usuario('administrador');
    gerente = await usuario('gerente');
  });

  it('o Gerente não dá o Administrador a ninguém, e cada tentativa fica no log', async () => {
    const como = comoUsuario(gerente);
    const professor = await como.post('funcionarios', pessoa('p@a.com', 'professor')).expect(201);
    const chefe = await comoUsuario(admin)
      .post('funcionarios', pessoa('chefe@a.com', 'administrador'))
      .expect(201);
    await comoUsuario(admin).post(`funcionarios/${chefe.body.id}/inativar`).expect(200);

    await como.post('funcionarios', pessoa('x@a.com', 'administrador')).expect(403);
    await como
      .post('funcionarios/convites', {
        pessoas: [pessoa('ok@a.com', 'professor'), pessoa('y@a.com', 'administrador')],
      })
      .expect(403);
    await como
      .put(`funcionarios/${professor.body.id}`, pessoa('p@a.com', 'administrador'))
      .expect(403);
    await como.post(`funcionarios/${chefe.body.id}/reativar`).expect(403);
    await como
      .post('equipe/convites', {
        email: 'z@a.com',
        nome: null,
        tipoDeAcessoId: tipos.administrador,
      })
      .expect(403);

    // Nada ficou gravado (nem a primeira pessoa do lote), e o log guardou as cinco tentativas.
    expect(
      await consultar(
        "SELECT email FROM usuario WHERE email IN ('x@a.com', 'y@a.com', 'ok@a.com', 'z@a.com')",
      ),
    ).toEqual([]);
    expect(await consultar("SELECT 1 FROM convite WHERE email = 'z@a.com'")).toEqual([]);
    expect(await consultar('SELECT ativo FROM usuario WHERE email = $1', ['chefe@a.com'])).toEqual([
      { ativo: false },
    ]);
    const negadas = await tentativasNegadas();
    expect(negadas).toHaveLength(5);
    expect(negadas.every((n) => n.sensivel && n.detalhe.includes('permissoes:editar'))).toBe(true);
  });

  it('o convite não serve para entregar o acesso maior de um usuário pendente', async () => {
    await comoUsuario(admin)
      .post('funcionarios', pessoa('pendente@a.com', 'administrador'))
      .expect(201);

    await comoUsuario(gerente)
      .post('equipe/convites', {
        email: 'pendente@a.com',
        nome: null,
        tipoDeAcessoId: tipos.professor,
      })
      .expect(403);
  });

  it('ninguém marca num tipo a permissão que não tem, mas pode desmarcar', async () => {
    // A API não dá Permissões a outro tipo: o teste grava direto, como um dado antigo faria.
    const [coordenacao] = await consultar<{ id: string }>(
      'INSERT INTO tipo_de_acesso (tenant_id, nome, permissoes) VALUES ($1, $2, $3) RETURNING id',
      [academia.id, 'Coordenação', ['inicio:ver', 'permissoes:ver', 'permissoes:editar']],
    );
    const coordenador = await criarUsuario(conexao, academia.id, {
      chave: 'professor',
      email: 'coordenador@a.com',
      senha: SENHA,
    });
    await consultar('UPDATE usuario SET tipo_de_acesso_id = $1 WHERE id = $2', [
      coordenacao?.id,
      coordenador,
    ]);
    const recepcao = [...(TIPOS_PADRAO.find((t) => t.chave === 'recepcao')?.permissoes ?? [])];
    const salvar = (permissoes: string[]) =>
      comoUsuario(coordenador).put(`tipos-de-acesso/${tipos.recepcao}`, { permissoes });

    await salvar([...recepcao, 'planos:excluir']).expect(403);
    await salvar(recepcao.filter((permissao) => permissao !== 'financeiro:criar')).expect(200);

    expect((await tentativasNegadas()).map((n) => n.detalhe)).toContain(
      'Sem a permissão planos:excluir em PUT /api/tipos-de-acesso/:id',
    );
  });

  it('só um Administrador mexe no acesso de um Administrador', async () => {
    const socia = await comoUsuario(admin)
      .post('funcionarios', pessoa('socia@a.com', 'administrador'))
      .expect(201);
    const antes = (await tentativasNegadas()).length;
    const como = comoUsuario(gerente);
    const caminho = `funcionarios/${socia.body.id}`;

    await como.put(caminho, pessoa('socia@a.com', 'professor')).expect(403);
    await como.post(`${caminho}/inativar`).expect(403);
    await como.delete(caminho).expect(403);

    expect((await tentativasNegadas()).length).toBe(antes + 3);
    // O que não é acesso continua liberado para quem edita a equipe.
    await como
      .put(caminho, { ...pessoa('socia@a.com', 'administrador'), telefone: '11987654321' })
      .expect(200);

    // Depois de voltar para "Sem acesso", o login de Administrador continua protegido.
    await comoUsuario(admin)
      .put(caminho, { ...pessoa('socia@a.com', 'administrador'), tipoDeAcessoId: null })
      .expect(200);
    await como.delete(caminho).expect(403);
  });

  it('a academia nunca fica sem um Administrador que consiga entrar', async () => {
    const cadastrarComSenha = async (email: string) => {
      const criado = await comoUsuario(admin)
        .post('funcionarios', pessoa(email, 'administrador'))
        .expect(201);
      const [usuario] = await consultar<{ id: string }>(
        'UPDATE usuario SET senha_hash = (SELECT senha_hash FROM usuario WHERE id = $1) ' +
          'WHERE email = $2 RETURNING id',
        [admin, email],
      );
      return { id: criado.body.id as string, email, usuarioId: usuario?.id ?? '' };
    };
    const ana = await cadastrarComSenha('ana@a.com');
    const bia = await cadastrarComSenha('bia@a.com');
    // Sobram só as duas: os outros Administradores do arquivo são convites pendentes, que não contam.
    await consultar('UPDATE usuario SET ativo = false WHERE id = $1', [admin]);
    const emAtividade = () =>
      consultar<{ email: string }>(
        'SELECT u.email FROM usuario u JOIN tipo_de_acesso t ON t.id = u.tipo_de_acesso_id ' +
          "WHERE t.chave = 'administrador' AND u.ativo AND u.senha_hash IS NOT NULL",
      );

    // Uma inativa a outra ao mesmo tempo: só uma consegue.
    const respostas = await aoMesmoTempo(() => [
      comoUsuario(ana.usuarioId).post(`funcionarios/${bia.id}/inativar`),
      comoUsuario(bia.usuarioId).post(`funcionarios/${ana.id}/inativar`),
    ]);
    expect(respostas.map((resposta) => resposta.status).sort()).toEqual([200, 409]);
    const restantes = await emAtividade();
    expect(restantes).toHaveLength(1);

    const ultima = restantes[0]?.email === ana.email ? ana : bia;
    const como = comoUsuario(ultima.usuarioId);
    const caminho = `funcionarios/${ultima.id}`;
    for (const tentativa of [
      como.put(caminho, pessoa(ultima.email, 'professor')),
      como.post(`${caminho}/inativar`),
      como.delete(caminho),
    ]) {
      const resposta = await tentativa.expect(409);
      expect(resposta.body.message).toContain('único Administrador ativo');
    }
    expect(await emAtividade()).toHaveLength(1);

    // Com outro Administrador em atividade, a saída é aceita.
    await consultar('UPDATE usuario SET ativo = true WHERE id = $1', [admin]);
    await como.post(`${caminho}/inativar`).expect(200);
  });
});

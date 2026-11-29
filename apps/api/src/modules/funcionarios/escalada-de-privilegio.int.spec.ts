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
    const chamar = (metodo: 'post' | 'put', caminho: string, corpo: object = {}) =>
      request(app.getHttpServer())
        [metodo](`/api/${caminho}`)
        .set('Host', `${academia.slug}.localhost:3000`)
        .set('Authorization', `Bearer ${token}`)
        .send(corpo);
    return {
      post: (caminho: string, corpo?: object) => chamar('post', caminho, corpo),
      put: (caminho: string, corpo: object) => chamar('put', caminho, corpo),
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
});

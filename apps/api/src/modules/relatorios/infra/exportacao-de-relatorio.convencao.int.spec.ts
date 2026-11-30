import { verificarConvencaoDeRls } from '../../platform/infra/database/convencao-rls';
import { usarBancoDeTeste } from '../../platform/testing/banco-de-teste';

describe('tabela exportacao_de_relatorio', () => {
  const banco = usarBancoDeTeste();

  it('segue a convenção de RLS por tenant', async () => {
    const migrador = await banco.conectarComoMigrador();

    expect(
      await verificarConvencaoDeRls(migrador, { tabelas: ['exportacao_de_relatorio'] }),
    ).toEqual([]);
  });
});

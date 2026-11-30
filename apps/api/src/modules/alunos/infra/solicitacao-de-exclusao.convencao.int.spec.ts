import { verificarConvencaoDeRls } from '../../platform/infra/database/convencao-rls';
import { usarBancoDeTeste } from '../../platform/testing/banco-de-teste';

describe('tabela solicitacao_de_exclusao', () => {
  const banco = usarBancoDeTeste();

  it('segue a convenção de RLS por tenant', async () => {
    const migrador = await banco.conectarComoMigrador();

    expect(
      await verificarConvencaoDeRls(migrador, { tabelas: ['solicitacao_de_exclusao'] }),
    ).toEqual([]);
  });
});

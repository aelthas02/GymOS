import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { progressoNoPasso, respostasDaCarla } from './sessao.fixture';

const catraca: Schemas['DispositivoDto'] = {
  id: '3f7c1d28-9a4b-4e63-8d51-000000000001',
  nome: 'Catraca facial, modelo X',
  tipo: 'catraca',
  local: 'Entrada principal',
  metodos: ['facial', 'biometria'],
  unidadeId: null,
  agenteId: null,
  online: false,
  ultimoBatimentoEm: null,
};

const dispositivos: Schemas['ListaDeDispositivosDto'] = { itens: [catraca] };
const agentes: Schemas['ListaDeAgentesDto'] = { itens: [] };
const codigo: Schemas['CodigoDePareamentoDto'] = {
  codigo: '4F792K',
  codigoFormatado: '4F7-92K',
  expiraEm: '2026-11-19T12:30:00.000Z',
};

/** `Passo4.html`: catraca informada, código gerado e nenhum agente pareado. */
const fixture: FixtureDeTela = {
  respostas: [
    { caminho: '/public/tenant/agente-catraca', corpo: { disponivel: true, versao: '0.2.0' } },
    {
      caminho: '/primeiros-passos',
      corpo: progressoNoPasso(4, { dispositivoId: catraca.id }),
    },
    { caminho: '/dispositivos', corpo: dispositivos },
    { caminho: '/agentes-da-catraca', corpo: agentes },
    { caminho: '/agentes-da-catraca/codigos', metodo: 'POST', status: 201, corpo: codigo },
    ...respostasDaCarla,
  ],
};

export default fixture;

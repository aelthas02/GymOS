import { RepositorioDeAlunos } from '../modules/alunos/application/portas';
import { RepositorioDeModulos } from '../modules/autenticacao/application/portas';
import { RepositorioDePagamentos } from '../modules/cobranca/application/portas';
import { setorDaOrigem } from '../modules/cobranca/domain/pagamento';
import {
  RepositorioDeCategorias,
  RepositorioDeConfiguracaoDaLoja,
  RepositorioDeMovimentos,
  RepositorioDePedidos,
  RepositorioDeProdutos,
} from '../modules/loja/application/portas';
import {
  CORES_SUGERIDAS_DE_CATEGORIA,
  type NomeDeCorDeCategoria,
} from '../modules/loja/domain/catalogo';
import { type MotivoDoCancelamento, prazoDeRetirada } from '../modules/loja/domain/pedido';
import { ALUNOS_DO_SEED } from './alunos';
import type { ModuloDeSeed } from './modulo-de-seed';

interface CategoriaDoSeed {
  nome: string;
  cor: NomeDeCorDeCategoria;
  ativa: boolean;
}

/** As categorias de LojaCategorias.html, na ordem da vitrine. */
export const CATEGORIAS_DO_SEED: readonly CategoriaDoSeed[] = [
  { nome: 'Suplementos', cor: 'verde', ativa: true },
  { nome: 'Vestuário', cor: 'laranja', ativa: true },
  { nome: 'Acessórios', cor: 'roxo', ativa: true },
  { nome: 'Bebidas e snacks', cor: 'amarelo', ativa: true },
  { nome: 'Aulas avulsas', cor: 'azul', ativa: false },
];

interface ProdutoDoSeed {
  nome: string;
  categoria: string;
  sku: string;
  precoCentavos: number;
  custoCentavos: number;
  estoque: number;
  estoqueMinimo: number;
  descricao: string;
  ativo: boolean;
}

/** Os seis produtos de LojaProdutos.html. A camiseta está abaixo do mínimo e a barra, zerada. */
export const PRODUTOS_DO_SEED: readonly ProdutoDoSeed[] = [
  produto(
    'Whey protein 900 g',
    'Suplementos',
    'WH-900',
    12900,
    8200,
    24,
    5,
    'Sabor chocolate, 30 doses.',
  ),
  produto('Creatina 300 g', 'Suplementos', 'CR-300', 8900, 5400, 18, 5, 'Monoidratada, 60 doses.'),
  produto('Camiseta dry', 'Vestuário', 'CM-DRY', 5900, 3100, 6, 10, 'Tecido leve que seca rápido.'),
  produto('Coqueteleira', 'Acessórios', 'CQ-600', 2500, 1100, 32, 5, '600 ml, com compartimento.'),
  produto('Barra de proteína', 'Bebidas e snacks', 'BR-PRO', 900, 500, 0, 5, 'Unidade de 45 g.'),
  {
    ...produto('Luva de treino', 'Acessórios', 'LV-TRE', 4900, 2600, 11, 5, 'Par, tamanho único.'),
    ativo: false,
  },
];

function produto(
  nome: string,
  categoria: string,
  sku: string,
  precoCentavos: number,
  custoCentavos: number,
  estoque: number,
  estoqueMinimo: number,
  descricao: string,
): ProdutoDoSeed {
  return {
    nome,
    categoria,
    sku,
    precoCentavos,
    custoCentavos,
    estoque,
    estoqueMinimo,
    descricao,
    ativo: true,
  };
}

interface PedidoDoSeed {
  numero: number;
  aluno: string;
  itens: ReadonlyArray<readonly [sku: string, quantidade: number]>;
  criadoEm: string;
  situacao: 'aguardando_retirada' | 'entregue' | 'cancelado';
}

/**
 * Os pedidos de LojaPedidos.html. O #1039 aparece lá como "Pagamento pendente", mas um PIX não pago
 * vence em 15 minutos (e a barra está zerada): no seed ele está cancelado
 * (docs/design/inconsistencias.md).
 */
export const PEDIDOS_DO_SEED: readonly PedidoDoSeed[] = [
  {
    numero: 1039,
    aluno: 'Bruno Lima',
    itens: [['BR-PRO', 3]],
    criadoEm: '2026-11-17T18:10:00-03:00',
    situacao: 'cancelado',
  },
  {
    numero: 1040,
    aluno: 'Larissa Nunes',
    itens: [['CM-DRY', 1]],
    criadoEm: '2026-11-18T07:40:00-03:00',
    situacao: 'entregue',
  },
  {
    numero: 1041,
    aluno: 'Paulo Reis',
    itens: [
      ['CR-300', 1],
      ['CQ-600', 1],
    ],
    criadoEm: '2026-11-18T19:05:00-03:00',
    situacao: 'entregue',
  },
  {
    numero: 1042,
    aluno: 'Marina Costa',
    itens: [['WH-900', 1]],
    criadoEm: '2026-11-19T08:15:00-03:00',
    situacao: 'aguardando_retirada',
  },
];

/**
 * Liga o módulo extra `loja` na Ritmo (o plano base não o traz) e cria o catálogo e os pedidos das
 * telas da Loja, com os pagamentos no setor Loja. Os pagamentos são gravados sem evento (sem NFC-e).
 * Idempotente: não mexe num módulo já ligado ou desligado à mão nem numa loja que já tem categorias.
 * As regras ficam no padrão, que é o de LojaConfig.html.
 */
export const seedDaLoja: ModuloDeSeed = {
  nome: 'loja',
  dependeDe: ['alunos'],
  async executar(app, contexto) {
    const modulos = app.get(RepositorioDeModulos);
    const categorias = app.get(RepositorioDeCategorias);
    const produtos = app.get(RepositorioDeProdutos);
    const movimentos = app.get(RepositorioDeMovimentos);
    const pedidos = app.get(RepositorioDePedidos);
    const configuracoes = app.get(RepositorioDeConfiguracaoDaLoja);
    const pagamentos = app.get(RepositorioDePagamentos);
    const alunos = app.get(RepositorioDeAlunos);
    await contexto.noTenant(async () => {
      if ((await modulos.sobrescritas()).loja === undefined) {
        await modulos.sobrescrever('loja', true);
      }
      if ((await categorias.listar()).length > 0) {
        return;
      }
      const idDaCategoria = new Map<string, string>();
      for (const [indice, categoria] of CATEGORIAS_DO_SEED.entries()) {
        const criada = await categorias.criar({
          ...categoria,
          cor: CORES_SUGERIDAS_DE_CATEGORIA[categoria.cor],
          posicao: indice + 1,
        });
        idDaCategoria.set(categoria.nome, criada.id);
      }
      const doSku = new Map<string, { id: string; nome: string; precoCentavos: number }>();
      for (const [indice, { categoria, estoque, ...dados }] of PRODUTOS_DO_SEED.entries()) {
        // Um segundo entre eles: a lista do painel segue a ordem do cadastro.
        const criadoEm = new Date(Date.parse('2026-10-01T12:00:00Z') + indice * 1000);
        const criado = await produtos.criar({
          ...dados,
          categoriaId: idDaCategoria.get(categoria) as string,
          fotoChave: null,
          apareceNoApp: true,
          avisarEstoqueBaixo: true,
          estoque,
          criadoEm,
        });
        doSku.set(dados.sku, criado);
        if (estoque > 0) {
          await movimentos.registrar({
            produtoId: criado.id,
            tipo: 'entrada_inicial',
            quantidade: estoque,
            estoqueDepois: estoque,
            pedidoId: null,
            usuarioId: null,
            ocorridoEm: criadoEm,
          });
        }
      }
      for (const dados of PEDIDOS_DO_SEED) {
        const cpf = ALUNOS_DO_SEED.find((item) => item.nome === dados.aluno)?.cpf;
        const alunoId = cpf ? await alunos.idPorCpf(cpf) : null;
        if (!alunoId) {
          throw new Error(`Seed da loja: o aluno ${dados.aluno} não foi encontrado.`);
        }
        const itens = dados.itens.map(([sku, quantidade]) => {
          const item = doSku.get(sku) as { id: string; nome: string; precoCentavos: number };
          return {
            produtoId: item.id,
            nome: item.nome,
            quantidade,
            precoUnitarioCentavos: item.precoCentavos,
            precoComDescontoCentavos: item.precoCentavos,
            totalCentavos: item.precoCentavos * quantidade,
          };
        });
        const total = itens.reduce((soma, item) => soma + item.totalCentavos, 0);
        const criadoEm = new Date(dados.criadoEm);
        const cancelado = dados.situacao === 'cancelado';
        const motivo: MotivoDoCancelamento | null = cancelado ? 'reserva_expirada' : null;
        const pagamento = cancelado
          ? null
          : await pagamentos.criar({
              parcelaId: null,
              cobrancaId: null,
              contratoId: null,
              alunoId,
              valorCentavos: total,
              taxaCentavos: 0,
              forma: 'pix',
              canal: 'balcao',
              origem: 'loja',
              setor: setorDaOrigem('loja'),
              emDuplicidade: false,
              provedor: null,
              idEventoExterno: null,
              confirmadoEm: criadoEm,
            });
        await pedidos.criar({
          numero: dados.numero,
          alunoId,
          itens,
          subtotalCentavos: total,
          descontoCentavos: 0,
          totalCentavos: total,
          desconto: null,
          entrega: 'retirada',
          forma: 'pix',
          situacao: dados.situacao,
          motivoDoCancelamento: motivo,
          reservaAtiva: false,
          reservaExpiraEm: cancelado ? new Date(criadoEm.getTime() + 15 * 60_000) : null,
          cobrancaId: null,
          pagamentoId: pagamento?.id ?? null,
          pagoEm: pagamento ? criadoEm : null,
          retirarAte: pagamento ? prazoDeRetirada(criadoEm, 3) : null,
          entregueEm:
            dados.situacao === 'entregue' ? new Date(criadoEm.getTime() + 3_600_000) : null,
          canceladoEm: cancelado ? new Date(criadoEm.getTime() + 15 * 60_000) : null,
          criadoEm,
        });
      }
      await configuracoes.definirUltimoNumero(
        Math.max(...PEDIDOS_DO_SEED.map((pedido) => pedido.numero)),
      );
    });
  },
};

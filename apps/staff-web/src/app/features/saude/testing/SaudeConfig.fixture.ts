import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { idDaSaude, respostasDaSessao } from './sessao.fixture';

const configuracao: Schemas['ConfiguracaoDeAvaliacoesDto'] = {
  periodicidadeDias: 90,
  avisoAntesDias: 10,
  camposObrigatorios: ['peso', 'altura', 'gordura'],
  mostrarNoAppPorPadrao: true,
  metaMensal: 40,
};

const tipo = (
  n: number,
  nome: string,
  chave: string,
  pode: boolean,
): Schemas['TipoQueVeAvaliacoesDto'] => ({
  tipoDeAcessoId: idDaSaude(500 + n),
  nome,
  chave,
  pode,
});

/** Os blocos "Avaliações físicas" e "Privacidade" de `SaudeConfig.html`. */
const quemVe: Schemas['TipoQueVeAvaliacoesDto'][] = [
  tipo(1, 'Gerente', 'gerente', true),
  tipo(2, 'Recepção', 'recepcao', false),
  tipo(3, 'Professor', 'professor', true),
  tipo(4, 'Nutricionista', 'nutricionista', true),
];

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaSessao,
    { caminho: '/saude/configuracoes/avaliacoes', corpo: configuracao },
    { caminho: '/saude/configuracoes/quem-pode-ver', corpo: quemVe },
  ],
};

export default fixture;

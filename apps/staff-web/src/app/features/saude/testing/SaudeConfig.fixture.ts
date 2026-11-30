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

const renata = { id: idDaSaude(900), nome: 'Renata Alves' };

/** O bloco "Nutrição" de `SaudeConfig.html`. */
const nutricao: Schemas['ConfiguracaoDaAgendaDeNutricaoDto'] = {
  profissionalId: null,
  diasDeAtendimento: [1, 2, 3, 4, 5],
  inicio: '08:00',
  fim: '17:00',
  duracaoMinutos: 50,
  almocoInicio: '12:00',
  almocoFim: '13:00',
  cancelamentoSemPenalidadeHoras: 24,
  faltaAutomatica: true,
  lembreteHorasAntes: 24,
  profissional: renata,
  profissionais: [renata],
};

/** O bloco "Personal trainer" de `SaudeConfig.html`. */
const personal: Schemas['ConfiguracaoDePersonalDto'] = {
  duracaoMinutos: 60,
  validadeDias: 90,
  cancelamentoSemPerderHoras: 12,
  lembreteHorasAntes: 2,
};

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
    { caminho: '/saude/configuracoes/nutricao', corpo: nutricao },
    { caminho: '/saude/configuracoes/personal', corpo: personal },
  ],
};

export default fixture;

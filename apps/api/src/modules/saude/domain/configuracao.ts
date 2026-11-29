// Configuração das avaliações físicas (blocos "Avaliações físicas" e "Privacidade" de SaudeConfig).
// Exigir a autorização do aluno e registrar todo acesso não são opções: dado de saúde só entra com
// consentimento e toda leitura vai para o log (LGPD, T13c).

import { CAMPOS_DE_MEDIDA, CAMPOS_SEMPRE_OBRIGATORIOS, type CampoDeMedida } from './avaliacao';

export interface ConfiguracaoDeAvaliacoes {
  /** Refazer a avaliação a cada N dias. */
  periodicidadeDias: number;
  /** Avisar o aluno M dias antes do fim do prazo. */
  avisoAntesDias: number;
  camposObrigatorios: CampoDeMedida[];
  mostrarNoAppPorPadrao: boolean;
  /** Meta de avaliações no mês (a tela não tem campo; o KPI a mostra). */
  metaMensal: number;
}

export const CONFIGURACAO_PADRAO: ConfiguracaoDeAvaliacoes = {
  periodicidadeDias: 90,
  avisoAntesDias: 10,
  camposObrigatorios: ['peso', 'altura', 'gordura'],
  mostrarNoAppPorPadrao: true,
  metaMensal: 40,
};

export class ConfiguracaoDaSaudeInvalidaError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'ConfiguracaoDaSaudeInvalidaError';
  }
}

function inteiroEntre(valor: number, minimo: number, maximo: number, nome: string): number {
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw new ConfiguracaoDaSaudeInvalidaError(`${nome}: use um número de ${minimo} a ${maximo}.`);
  }
  return valor;
}

export function validarConfiguracaoDeAvaliacoes(
  config: ConfiguracaoDeAvaliacoes,
): ConfiguracaoDeAvaliacoes {
  const periodicidadeDias = inteiroEntre(
    config.periodicidadeDias,
    7,
    730,
    'Refazer avaliação a cada',
  );
  const avisoAntesDias = inteiroEntre(config.avisoAntesDias, 0, 90, 'Avisar o aluno antes');
  if (avisoAntesDias >= periodicidadeDias) {
    throw new ConfiguracaoDaSaudeInvalidaError(
      'O aviso precisa ser menor que o prazo para refazer.',
    );
  }
  const desconhecido = config.camposObrigatorios.find((campo) => !CAMPOS_DE_MEDIDA.includes(campo));
  if (desconhecido !== undefined) {
    throw new ConfiguracaoDaSaudeInvalidaError('Campo obrigatório desconhecido.');
  }
  const marcados = new Set([...CAMPOS_SEMPRE_OBRIGATORIOS, ...config.camposObrigatorios]);
  return {
    periodicidadeDias,
    avisoAntesDias,
    camposObrigatorios: CAMPOS_DE_MEDIDA.filter((campo) => marcados.has(campo)),
    mostrarNoAppPorPadrao: config.mostrarNoAppPorPadrao,
    metaMensal: inteiroEntre(config.metaMensal, 0, 100_000, 'Meta mensal'),
  };
}

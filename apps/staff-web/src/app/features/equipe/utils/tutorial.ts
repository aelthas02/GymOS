import type { ConfiguracaoDeTutorial } from '@gymos/ui';

/** `TutEquipe.html`: três blocos, com os alvos `data-tutorial` da página. */
export const TUTORIAL_EQUIPE: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'lista', numero: 1, texto: 'Funcionários por cargo e tipo de acesso' },
    { alvo: 'painel', numero: 2, texto: 'Cadastre ou edite um funcionário aqui' },
    { alvo: 'cabecalho', numero: 3, texto: 'Resumo e atalhos da equipe' },
  ],
};

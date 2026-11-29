import type { ConfiguracaoDeTutorial } from '@gymos/ui';

/**
 * `TutSaude.html` é desenhado sobre a aba Nutrição (T30b e T30c fecham o overlay dela). Aqui os
 * mesmos blocos, na mesma ordem, aplicados à aba Avaliações físicas.
 */
export const TUTORIAL_AVALIACOES: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'recentes', numero: 1, texto: 'Avaliações recentes e situação de cada uma' },
    { alvo: 'formulario', numero: 2, texto: 'Preencha aqui a avaliação do aluno' },
    { alvo: 'indicadores', numero: 3, texto: 'Indicadores de avaliações' },
    { alvo: 'abas', numero: 4, texto: 'Nutrição, avaliações, personal e configurações' },
    { alvo: 'nova', numero: 5, texto: 'Registre uma nova avaliação' },
  ],
};

export const TUTORIAL_CONFIGURACOES: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'avaliacoes', numero: 1, texto: 'Prazo para refazer, aviso e campos exigidos' },
    { alvo: 'privacidade', numero: 2, texto: 'Quem vê e o que aparece no app' },
  ],
};

import type { ConfiguracaoDeTutorial } from '@gymos/ui';

/** Os blocos, os números e os textos de `TutSaude.html`, desenhado sobre a aba Nutrição (T30b). */
export const TUTORIAL_NUTRICAO: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'agenda', numero: 1, texto: 'Agenda da nutricionista, semana a semana' },
    { alvo: 'consultas', numero: 2, texto: 'Consultas agendadas e situação de cada uma' },
    { alvo: 'planos', numero: 3, texto: 'Planos alimentares enviados ao aluno' },
    { alvo: 'indicadores', numero: 4, texto: 'Indicadores de consultas e planos' },
    { alvo: 'abas', numero: 5, texto: 'Nutrição, avaliações, personal e configurações' },
    { alvo: 'nova', numero: 6, texto: 'Marque uma nova consulta' },
  ],
};

/**
 * Na aba Avaliações físicas, os mesmos tipos de bloco de `TutSaude.html`, com textos próprios.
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
    { alvo: 'nutricao', numero: 3, texto: 'Agenda da nutricionista e regras das consultas' },
  ],
};

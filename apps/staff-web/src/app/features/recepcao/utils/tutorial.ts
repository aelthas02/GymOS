import type { ConfiguracaoDeTutorial } from '@gymos/ui';

/** Blocos, números e textos de `TutRecepcao.html`. */
export const TUTORIAL_DA_RECEPCAO: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'acoes', numero: 1, texto: 'Ações rápidas do balcão: check-in, cadastro e conversa' },
    { alvo: 'busca', numero: 2, texto: 'Busque o aluno por nome, CPF ou telefone' },
    { alvo: 'chegando', numero: 3, texto: 'Quem está chegando agora' },
    { alvo: 'cobrancas', numero: 4, texto: 'Cobranças e avisos do dia' },
  ],
};

/** Falar com aluno não tem `Tut*.html`: um tutorial curto próprio. */
export const TUTORIAL_DE_FALAR: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'conversas', numero: 1, texto: 'Escolha quem chamar' },
    { alvo: 'conversa', numero: 2, texto: 'Converse e cobre por aqui' },
    { alvo: 'resumo', numero: 3, texto: 'Situação e balcão' },
  ],
};

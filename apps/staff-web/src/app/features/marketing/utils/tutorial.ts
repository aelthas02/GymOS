import type { ConfiguracaoDeTutorial } from '@gymos/ui';

/** `TutMarketing.html`: cinco blocos sobre a tela de publicar. */
export const TUTORIAL_PUBLICAR: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'arte', numero: 1, texto: 'Escolha o modelo e personalize a arte' },
    { alvo: 'canais', numero: 2, texto: 'Escolha os canais e publique ou agende' },
    { alvo: 'previa', numero: 3, texto: 'Prévia de como a publicação vai ficar' },
    { alvo: 'abas', numero: 4, texto: 'Mensagens, grupos, resultados e configurações' },
    { alvo: 'cabecalho', numero: 5, texto: 'Conecte suas redes sociais' },
  ],
};

// Abas sem `Tut*.html` próprio (o "?" existe nas referências).

export const TUTORIAL_MENSAGENS: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'editor', numero: 1, texto: 'Escreva a mensagem e escolha o público' },
    { alvo: 'previa', numero: 2, texto: 'Como a mensagem chega para o aluno' },
    { alvo: 'modelos', numero: 3, texto: 'Reaproveite um modelo salvo' },
  ],
};

export const TUTORIAL_GRUPOS: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'lista', numero: 1, texto: 'Grupos, membros e avisos' },
    { alvo: 'novo', numero: 2, texto: 'Crie um grupo por plano ou aula' },
  ],
};

export const TUTORIAL_RESULTADOS: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'indicadores', numero: 1, texto: 'Os números do mês' },
    { alvo: 'agenda', numero: 2, texto: 'O que está agendado na semana' },
    { alvo: 'resultados', numero: 3, texto: 'Resultado por publicação e canal' },
  ],
};

export const TUTORIAL_CONFIGURACOES: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'contas', numero: 1, texto: 'Estado das contas conectadas' },
    { alvo: 'identidade', numero: 2, texto: 'Identidade aplicada às artes' },
    { alvo: 'regras', numero: 3, texto: 'Regras de envio de mensagens' },
    { alvo: 'aprovacao', numero: 4, texto: 'Aprovação e padrões' },
  ],
};

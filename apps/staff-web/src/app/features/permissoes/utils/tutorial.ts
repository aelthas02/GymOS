import type { ConfiguracaoDeTutorial } from '@gymos/ui';

/** `TutPermissoes.html`: três blocos, com os alvos `data-tutorial` da tela. */
export const TUTORIAL_PERMISSOES: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'matriz', numero: 1, texto: 'Marque o que o tipo de acesso pode fazer' },
    { alvo: 'tipos', numero: 2, texto: 'Escolha o tipo de acesso a configurar' },
    { alvo: 'abas', numero: 3, texto: 'Veja quem fez cada alteração no log' },
  ],
};

/** Tutorial do Log de atividades (sem `Tut*.html` próprio: o "?" existe na referência). */
export const TUTORIAL_LOG: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'filtros', numero: 1, texto: 'Filtre por usuário, módulo, período e tipo' },
    {
      alvo: 'tabela',
      numero: 2,
      texto: 'Quem fez o quê e quando; alterações sensíveis em destaque',
    },
    { alvo: 'abas', numero: 3, texto: 'Volte aos tipos de acesso' },
  ],
};

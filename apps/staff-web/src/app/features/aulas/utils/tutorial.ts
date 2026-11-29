import type { ConfiguracaoDeTutorial } from '@gymos/ui';

/** `TutAulas.html`: quatro blocos sobre a grade semanal. */
export const TUTORIAL_GRADE: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'grade', numero: 1, texto: 'Grade da semana com as vagas de cada aula' },
    { alvo: 'painel', numero: 2, texto: 'Cadastre uma nova aula aqui' },
    { alvo: 'abas', numero: 3, texto: 'Grade, aulas cadastradas, reservas e configurações' },
    { alvo: 'cabecalho', numero: 4, texto: 'Crie uma aula ou ajuste a semana' },
  ],
};

// Telas de Aulas sem `Tut*.html` próprio (o "?" existe nas referências).

export const TUTORIAL_CADASTRADAS: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'indicadores', numero: 1, texto: 'Situação das aulas: ocupação, professor e fila' },
    { alvo: 'lista', numero: 2, texto: 'Edite ou exclua uma aula' },
    { alvo: 'abas', numero: 3, texto: 'Grade, aulas cadastradas, reservas e configurações' },
  ],
};

export const TUTORIAL_RESERVAS: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'alunos', numero: 1, texto: 'Quem reservou, quem veio e a lista de espera' },
    { alvo: 'hoje', numero: 2, texto: 'Escolha uma aula de hoje' },
    { alvo: 'cabecalho', numero: 3, texto: 'Reserve uma vaga para um aluno' },
  ],
};

export const TUTORIAL_REGRAS: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'reservas', numero: 1, texto: 'Quando e como o aluno reserva' },
    { alvo: 'faltas', numero: 2, texto: 'Bloqueio por faltas' },
    { alvo: 'fila', numero: 3, texto: 'O que acontece quando a aula lota' },
    { alvo: 'avisos', numero: 4, texto: 'Avisos enviados pelo app' },
  ],
};

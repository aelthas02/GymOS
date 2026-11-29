import type { ConfiguracaoDeTutorial } from '@gymos/ui';

/** `TutConfig.html`: seis blocos; o de um bloco oculto é pulado pelo `TutorialOverlay`. */
export const TUTORIAL_CONFIGURACOES: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'identidade', numero: 1, texto: 'Cor, nome e logotipo que o aluno vê no app' },
    { alvo: 'redes', numero: 2, texto: 'Conecte Instagram, Facebook e WhatsApp' },
    { alvo: 'alertas', numero: 3, texto: 'Defina em quantos dias sem treinar o alerta dispara' },
    { alvo: 'catraca', numero: 4, texto: 'Conecte e teste a catraca' },
    { alvo: 'contratos', numero: 5, texto: 'Tolerância de atraso do contrato' },
    { alvo: 'senha', numero: 6, texto: 'Troque a senha do seu login' },
  ],
};

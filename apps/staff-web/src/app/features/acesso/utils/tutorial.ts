import type { ConfiguracaoDeTutorial } from '@gymos/ui';

/** `TutAcesso.html`: cinco blocos da aba "Acessos ao vivo". */
export const TUTORIAL_AO_VIVO: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'lista', numero: 1, texto: 'Cada entrada na hora: método e resultado' },
    { alvo: 'indicadores', numero: 2, texto: 'Números do dia' },
    { alvo: 'alertas', numero: 3, texto: 'Alertas que pedem sua atenção' },
    { alvo: 'abas', numero: 4, texto: 'Troque entre acessos, histórico e catraca' },
    { alvo: 'ocupacao', numero: 5, texto: 'Lotação ao longo do dia' },
  ],
};

/** Histórico e Catraca não têm `Tut*.html`, mas as referências têm o "?". */
export const TUTORIAL_HISTORICO: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'filtros', numero: 1, texto: 'Escolha o período e toque em Aplicar' },
    { alvo: 'indicadores', numero: 2, texto: 'Resumo da frequência no período' },
    { alvo: 'lista', numero: 3, texto: 'Quem está em risco aparece no fim' },
    { alvo: 'abas', numero: 4, texto: 'Troque entre acessos, histórico e catraca' },
  ],
};

export const TUTORIAL_CATRACA: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'dispositivos', numero: 1, texto: 'Status de cada equipamento e teste de conexão' },
    { alvo: 'regras', numero: 2, texto: 'Toque num valor para mudar a regra' },
    { alvo: 'biometria', numero: 3, texto: 'Cadastre a face ou a digital do aluno' },
    { alvo: 'agente', numero: 4, texto: 'O computador que fala com a catraca' },
  ],
};

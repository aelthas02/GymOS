import type { ConfiguracaoDeTutorial } from '@gymos/ui';

/** `TutLoja.html`: quatro blocos sobre a tela de produtos. */
export const TUTORIAL_PRODUTOS: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'cabecalho', numero: 1, texto: 'Procure ou cadastre um produto' },
    { alvo: 'lista', numero: 2, texto: 'Lista de produtos: preço, estoque e situação' },
    { alvo: 'formulario', numero: 3, texto: 'Preencha aqui os dados do produto' },
    { alvo: 'abas', numero: 4, texto: 'Categorias, pedidos e configurações da loja' },
  ],
};

// Telas da Loja sem `Tut*.html` próprio (o "?" existe nas referências).

export const TUTORIAL_CATEGORIAS: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'lista', numero: 1, texto: 'Categorias na ordem em que aparecem no app' },
    { alvo: 'formulario', numero: 2, texto: 'Crie ou edite uma categoria' },
    { alvo: 'abas', numero: 3, texto: 'Produtos, pedidos e configurações da loja' },
  ],
};

export const TUTORIAL_PEDIDOS: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'indicadores', numero: 1, texto: 'Vendas do mês, pedidos e estoque baixo' },
    { alvo: 'pedidos', numero: 2, texto: 'Abra um pedido para entregar ou cancelar' },
    { alvo: 'estoque', numero: 3, texto: 'O que está acabando' },
  ],
};

export const TUTORIAL_REGRAS: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'pagamentos', numero: 1, texto: 'Como o aluno paga e os descontos' },
    { alvo: 'estoque', numero: 2, texto: 'Controle de estoque e avisos' },
    { alvo: 'entrega', numero: 3, texto: 'Retirada, entrega e prazo' },
    { alvo: 'vitrine', numero: 4, texto: 'Vitrine do app e nota fiscal' },
  ],
};

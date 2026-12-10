import { createHash } from 'node:crypto';
import { somarDias } from '../modules/alunos/domain/datas';
import type { DataCivil } from '../modules/platform/domain/relogio';

// Funções puras do seed de volume (E7): sorteio determinístico, CPF válido, nomes fictícios e
// datas mensais. Nada aqui é dado real: nomes combinados de listas, CPFs gerados pelo dígito.

/** Gerador pseudoaleatório determinístico (mulberry32) a partir de um texto. */
export function sorteio(semente: string): () => number {
  let estado = createHash('sha256').update(semente).digest().readUInt32LE(0);
  return () => {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Inteiro entre `minimo` e `maximo`, inclusive. */
export const inteiro = (aleatorio: () => number, minimo: number, maximo: number): number =>
  minimo + Math.floor(aleatorio() * (maximo - minimo + 1));

export function escolher<T>(aleatorio: () => number, itens: readonly T[]): T {
  return itens[Math.floor(aleatorio() * itens.length)] as T;
}

/** Escolhe pelo peso: `[['pix', 45], ['cartao', 35]]`. */
export function pelosPesos<T>(aleatorio: () => number, opcoes: readonly (readonly [T, number])[]) {
  const total = opcoes.reduce((soma, [, peso]) => soma + peso, 0);
  let alvo = aleatorio() * total;
  for (const [valor, peso] of opcoes) {
    alvo -= peso;
    if (alvo < 0) {
      return valor;
    }
  }
  return (opcoes[opcoes.length - 1] as readonly [T, number])[0];
}

/** UUID determinístico (formato v4): o seed regrava sem duplicar. */
export function idDeterministico(nome: string): string {
  const h = createHash('sha256').update(`volume-seed:${nome}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** CPF válido (só dígitos) a partir de 9 dígitos de base. */
export function cpfComDigitos(base: string): string {
  const digito = (numeros: string): number => {
    const soma = [...numeros].reduce(
      (total, d, i) => total + Number(d) * (numeros.length + 1 - i),
      0,
    );
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const primeiro = digito(base);
  return `${base}${primeiro}${digito(`${base}${primeiro}`)}`;
}

/** CPF do aluno `indice` da academia `codigo` (1 a 9): base 7<codigo><índice em 7 dígitos>. */
export const cpfDoVolume = (codigo: number, indice: number): string =>
  cpfComDigitos(`7${codigo}${String(indice).padStart(7, '0')}`);

/** Celular fictício de São Paulo, único por academia e aluno. */
export const telefoneDoVolume = (codigo: number, indice: number): string =>
  `119${String(70_000_000 + codigo * 100_000 + indice)}`;

// Sem os nomes dos alunos das telas (Rafael, Camila, Pedro, Juliana, Bruno, Marina, Paulo, Larissa
// e Lucas), para nenhum cartão do volume se confundir com eles.
const PRIMEIROS_NOMES = [
  'Ana',
  'Beatriz',
  'Carlos',
  'Daniela',
  'Eduardo',
  'Fernanda',
  'Gabriel',
  'Helena',
  'Igor',
  'Isabela',
  'João Pedro',
  'Karina',
  'Leonardo',
  'Letícia',
  'Mateus',
  'Natália',
  'Otávio',
  'Patrícia',
  'Renan',
  'Sabrina',
  'Thiago',
  'Vanessa',
  'Vinícius',
  'Yasmin',
  'André',
  'Bianca',
  'Caio',
  'Débora',
  'Felipe',
  'Gabriela',
  'Henrique',
  'Jéssica',
  'Luana',
  'Marcelo',
  'Nicole',
  'Rodrigo',
  'Sofia',
  'Tatiane',
  'Victor',
  'Aline',
  'Diego',
  'Elaine',
  'Fábio',
  'Giovana',
  'Hugo',
  'Lívia',
  'Murilo',
  'Priscila',
  'Ricardo',
  'Tainá',
];

const SOBRENOMES = [
  'Albuquerque',
  'Barbosa',
  'Cardoso',
  'Dias',
  'Esteves',
  'Freitas',
  'Gomes',
  'Honorato',
  'Ishikawa',
  'Junqueira',
  'Lacerda',
  'Macedo',
  'Nascimento',
  'Oliveira',
  'Pacheco',
  'Queiroz',
  'Ramos',
  'Siqueira',
  'Tavares',
  'Uchoa',
  'Vasconcelos',
  'Xavier',
  'Zanetti',
  'Moreira',
  'Pires',
  'Rezende',
  'Sampaio',
  'Teixeira',
  'Vieira',
  'Andrade Lima',
  'Brito',
];

/** Nome fictício do aluno `indice` (únicos até 50 × 31 combinações por academia). */
export const nomeDoVolume = (codigo: number, indice: number): string =>
  `${PRIMEIROS_NOMES[indice % PRIMEIROS_NOMES.length]} ${
    SOBRENOMES[(indice * 7 + codigo * 3) % SOBRENOMES.length]
  }`;

/** O mesmo dia (limitado ao 28) no mês que fica `meses` meses depois (negativo: antes). */
export function mesmoDiaEmOutroMes(dia: DataCivil, meses: number, numero?: number): DataCivil {
  const ano = Number(dia.slice(0, 4));
  const mes = Number(dia.slice(5, 7)) - 1 + meses;
  const data = new Date(Date.UTC(ano, mes, Math.min(numero ?? Number(dia.slice(8, 10)), 28)));
  return data.toISOString().slice(0, 10) as DataCivil;
}

/** Instante de um dia e hora (HH:MM) em São Paulo (-03:00, sem horário de verão). */
export const emSaoPaulo = (dia: DataCivil, hora: string): Date =>
  new Date(`${dia}T${hora}:00-03:00`);

/** "07:05" a partir de minutos desde a meia-noite. */
export const hora = (minutos: number): string =>
  `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;

/** Os dias de `de` até `ate`, inclusive. */
export function diasEntre(de: DataCivil, ate: DataCivil): DataCivil[] {
  const dias: DataCivil[] = [];
  for (let dia = de; dia <= ate; dia = somarDias(dia, 1)) {
    dias.push(dia);
  }
  return dias;
}

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

export const nomeDoMes = (dia: DataCivil): string => MESES[Number(dia.slice(5, 7)) - 1] ?? '';

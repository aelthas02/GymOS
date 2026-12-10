// PDF do acompanhamento: A4 retrato, uma página, com as fontes padrão do formato (Helvetica) e sem
// dependência. A largura do texto vem das métricas da Helvetica (para alinhar e quebrar linhas); o
// logotipo entra como imagem RGB comprimida com o zlib do Node.
import { deflateSync } from 'node:zlib';
import type { DocumentoDoAcompanhamento, TabelaDoDocumento, Tom } from '../application/documento';

const LARGURA = 595.28;
const ALTURA = 841.89;
/** O objetivo do aluno ocupa no máximo 3 linhas, para a página não passar de uma. */
const LINHAS_DO_OBJETIVO = 3;
const MARGEM = 40;
const UTIL = LARGURA - 2 * MARGEM;
const DIREITA = LARGURA - MARGEM;

const TINTA = '#14181f';
const APAGADO = '#59616e';
const CLARO = '#8a919c';
const BORDA = '#e3e7ec';
const DIVISOR = '#eef1f4';
const PAUTA = '#c9ced6';
const BOM = '#138a5d';
const RUIM = '#b4401f';

// Larguras da Helvetica e da Helvetica-Bold (AFM padrão), em milésimos do corpo, de 32 a 126.
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const HELVETICA_NEGRITO = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
  611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
  278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];
const LARGURAS_ESPECIAIS: Readonly<Record<string, number>> = { '·': 278, º: 365, ª: 370, '°': 400 };

const TROCAS: Readonly<Record<string, string>> = {
  '−': '-',
  '–': '-',
  '—': '-',
  '…': '...',
  '’': "'",
  '‘': "'",
  '“': '"',
  '”': '"',
  ' ': ' ',
  ' ': ' ',
};

/** O texto no que a codificação WinAnsi tem; o resto vira "?". */
const normalizar = (texto: string): string =>
  [...texto.normalize('NFC')]
    .map((c) => TROCAS[c] ?? c)
    .join('')
    .replace(/[^\x20-\x7e\xa0-\xff]/g, '?');

const literal = (texto: string): string => normalizar(texto).replace(/[\\()]/g, (c) => `\\${c}`);

function larguraDoCaractere(c: string, negrito: boolean): number {
  const tabela = negrito ? HELVETICA_NEGRITO : HELVETICA;
  const codigo = c.charCodeAt(0);
  if (codigo >= 32 && codigo <= 126) {
    return tabela[codigo - 32] ?? 556;
  }
  if (LARGURAS_ESPECIAIS[c] !== undefined) {
    return LARGURAS_ESPECIAIS[c];
  }
  // Letra acentuada: a largura da letra sem o acento.
  const base = c.normalize('NFD').charCodeAt(0);
  return base >= 32 && base <= 126 ? (tabela[base - 32] ?? 556) : 556;
}

export function larguraDoTexto(
  texto: string,
  tamanho: number,
  negrito = false,
  espaco = 0,
): number {
  const caracteres = [...normalizar(texto)];
  const milesimos = caracteres.reduce((soma, c) => soma + larguraDoCaractere(c, negrito), 0);
  return (milesimos * tamanho) / 1000 + espaco * caracteres.length;
}

/** Quebra em linhas que cabem na largura, por palavra (uma palavra maior que a linha é cortada). */
export function quebrar(
  texto: string,
  largura: number,
  tamanho: number,
  negrito = false,
): string[] {
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (larguraDoTexto(tentativa, tamanho, negrito) <= largura) {
      atual = tentativa;
      continue;
    }
    if (atual) {
      linhas.push(atual);
    }
    atual = cortar(palavra, largura, tamanho, negrito);
  }
  if (atual) {
    linhas.push(atual);
  }
  return linhas;
}

/** As linhas do objetivo do aluno; o que passar de `LINHAS_DO_OBJETIVO` termina em reticências. */
function linhasDoObjetivo(texto: string): string[] {
  const linhas = quebrar(texto, UTIL, 10.5, true);
  if (linhas.length <= LINHAS_DO_OBJETIVO) {
    return linhas;
  }
  const visiveis = linhas.slice(0, LINHAS_DO_OBJETIVO);
  const ultima = linhas.slice(LINHAS_DO_OBJETIVO - 1).join(' ');
  visiveis[LINHAS_DO_OBJETIVO - 1] = cortar(ultima, UTIL, 10.5, true);
  return visiveis;
}

/** Corta com reticências o que não cabe na largura. */
export function cortar(texto: string, largura: number, tamanho: number, negrito = false): string {
  if (larguraDoTexto(texto, tamanho, negrito) <= largura) {
    return texto;
  }
  let fim = texto.length;
  while (fim > 1 && larguraDoTexto(`${texto.slice(0, fim)}...`, tamanho, negrito) > largura) {
    fim -= 1;
  }
  return `${texto.slice(0, fim).trimEnd()}...`;
}

const componentes = (hex: string): [number, number, number] => {
  const valor = Number.parseInt(hex.slice(1), 16);
  return [(valor >> 16) & 0xff, (valor >> 8) & 0xff, valor & 0xff];
};

const corPdf = (hex: string): string =>
  componentes(hex)
    .map((c) => (c / 255).toFixed(3))
    .join(' ');

/** A cor da academia escurecida, para títulos legíveis no papel branco. */
export function corEscura(hex: string, quanto = 0.35): string {
  return `#${componentes(hex)
    .map((c) =>
      Math.round(c * (1 - quanto))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** Tinta sobre cores claras, branco sobre escuras. */
const corSobre = (hex: string): string => {
  const [r, g, b] = componentes(hex);
  return r * 299 + g * 587 + b * 114 >= 128_000 ? TINTA : '#ffffff';
};

const corDoTom = (tom: Tom, padrao = TINTA): string =>
  tom === 'bom' ? BOM : tom === 'ruim' ? RUIM : padrao;

interface OpcoesDoTexto {
  tamanho?: number;
  negrito?: boolean;
  cor?: string;
  alinhar?: 'esquerda' | 'direita' | 'centro';
  /** Espaço extra entre letras (pt). */
  espaco?: number;
}

/** Comandos de uma página, em coordenadas de cima para baixo (topo = 0). */
class Tela {
  private readonly comandos: string[] = [];

  texto(valor: string, x: number, linhaDeBase: number, opcoes: OpcoesDoTexto = {}): number {
    const { tamanho = 10, negrito = false, cor = TINTA, alinhar = 'esquerda', espaco = 0 } = opcoes;
    const largura = larguraDoTexto(valor, tamanho, negrito, espaco);
    const inicio = alinhar === 'direita' ? x - largura : alinhar === 'centro' ? x - largura / 2 : x;
    this.comandos.push(
      `${corPdf(cor)} rg BT /${negrito ? 'F2' : 'F1'} ${tamanho} Tf ${espaco.toFixed(2)} Tc ` +
        `${inicio.toFixed(2)} ${(ALTURA - linhaDeBase).toFixed(2)} Td (${literal(valor)}) Tj ET`,
    );
    return largura;
  }

  linha(x1: number, y1: number, x2: number, y2: number, cor: string, espessura = 0.75): void {
    this.comandos.push(
      `${corPdf(cor)} RG ${espessura} w ${x1.toFixed(2)} ${(ALTURA - y1).toFixed(2)} m ` +
        `${x2.toFixed(2)} ${(ALTURA - y2).toFixed(2)} l S`,
    );
  }

  retangulo(
    x: number,
    topo: number,
    largura: number,
    altura: number,
    estilo: { preencher?: string; contorno?: string; raio?: number },
  ): void {
    const raio = Math.min(estilo.raio ?? 0, largura / 2, altura / 2);
    const y = ALTURA - topo - altura;
    const k = 0.5523 * raio;
    const n = (v: number) => v.toFixed(2);
    const caminho =
      raio > 0
        ? [
            `${n(x + raio)} ${n(y)} m`,
            `${n(x + largura - raio)} ${n(y)} l`,
            `${n(x + largura - raio + k)} ${n(y)} ${n(x + largura)} ${n(y + raio - k)} ${n(x + largura)} ${n(y + raio)} c`,
            `${n(x + largura)} ${n(y + altura - raio)} l`,
            `${n(x + largura)} ${n(y + altura - raio + k)} ${n(x + largura - raio + k)} ${n(y + altura)} ${n(x + largura - raio)} ${n(y + altura)} c`,
            `${n(x + raio)} ${n(y + altura)} l`,
            `${n(x + raio - k)} ${n(y + altura)} ${n(x)} ${n(y + altura - raio + k)} ${n(x)} ${n(y + altura - raio)} c`,
            `${n(x)} ${n(y + raio)} l`,
            `${n(x)} ${n(y + raio - k)} ${n(x + raio - k)} ${n(y)} ${n(x + raio)} ${n(y)} c h`,
          ].join(' ')
        : `${n(x)} ${n(y)} ${n(largura)} ${n(altura)} re`;
    const cores = [
      estilo.preencher ? `${corPdf(estilo.preencher)} rg` : '',
      estilo.contorno ? `${corPdf(estilo.contorno)} RG 0.75 w` : '',
    ].filter(Boolean);
    const pintura = estilo.preencher && estilo.contorno ? 'B' : estilo.preencher ? 'f' : 'S';
    this.comandos.push(`${cores.join(' ')} ${caminho} ${pintura}`);
  }

  imagem(nome: string, x: number, topo: number, largura: number, altura: number): void {
    this.comandos.push(
      `q ${largura.toFixed(2)} 0 0 ${altura.toFixed(2)} ${x.toFixed(2)} ${(ALTURA - topo - altura).toFixed(2)} cm /${nome} Do Q`,
    );
  }

  conteudo(): string {
    return this.comandos.join('\n');
  }
}

function titulo(tela: Tela, texto: string, y: number, cor: string): void {
  tela.texto(texto.toLocaleUpperCase('pt-BR'), MARGEM, y, {
    tamanho: 8.5,
    negrito: true,
    cor,
    espaco: 0.8,
  });
}

/** Tabela de três colunas (rótulo, valor, variação); devolve onde terminou. */
function tabela(
  tela: Tela,
  dados: TabelaDoDocumento,
  x: number,
  topo: number,
  largura: number,
): number {
  const xs = [x + 4, x + largura * 0.52, x + largura * 0.77];
  // Só o título (sem colunas de valor): ele ocupa a largura toda.
  const soTitulo = !dados.colunas[1] && !dados.colunas[2];
  const larguras = [
    soTitulo ? largura - 8 : largura * 0.5 - 8,
    largura * 0.25 - 6,
    largura * 0.23 - 4,
  ];
  dados.colunas.forEach((coluna, i) =>
    tela.texto(cortar(coluna, larguras[i] ?? 60, 8.5, true), xs[i] ?? x, topo + 10, {
      tamanho: 8.5,
      negrito: true,
      cor: APAGADO,
    }),
  );
  tela.linha(x, topo + 15, x + largura, topo + 15, BORDA);
  let y = topo + 15;
  if (dados.aviso) {
    for (const linha of quebrar(dados.aviso, largura - 8, 9)) {
      y += 13;
      tela.texto(linha, x + 4, y, { tamanho: 9, cor: APAGADO });
    }
    return y + 4;
  }
  for (const linha of dados.linhas) {
    const base = y + 11.5;
    tela.texto(cortar(linha.rotulo, larguras[0] ?? 100, 9.5), xs[0] ?? x, base, { tamanho: 9.5 });
    tela.texto(cortar(linha.valor, larguras[1] ?? 60, 9.5), xs[1] ?? x, base, { tamanho: 9.5 });
    tela.texto(cortar(linha.variacao, larguras[2] ?? 60, 9.5), xs[2] ?? x, base, {
      tamanho: 9.5,
      negrito: linha.tom !== null,
      cor: corDoTom(linha.tom),
    });
    y += 16;
    tela.linha(x, y, x + largura, y, DIVISOR);
  }
  return y;
}

/** Iniciais da academia para o quadro sem logotipo ("Academia Ritmo" → "AR"). */
function iniciais(nome: string): string {
  const partes = nome.split(/\s+/).filter((parte) => parte.length > 2 || /^[A-Z]/.test(parte));
  return (
    partes
      .slice(0, 2)
      .map((parte) => parte[0]?.toLocaleUpperCase('pt-BR') ?? '')
      .join('') || 'G'
  );
}

export function gerarPdfDoAcompanhamento(documento: DocumentoDoAcompanhamento): Buffer {
  const tela = new Tela();
  const cor = documento.academia.cor;
  const destaque = corEscura(cor);

  // ---------- Cabeçalho ----------
  const lado = 36;
  if (documento.academia.logotipo) {
    tela.imagem('Im1', MARGEM, 38, lado, lado);
  } else {
    tela.retangulo(MARGEM, 38, lado, lado, { preencher: cor, raio: 9 });
    tela.texto(iniciais(documento.academia.nome), MARGEM + lado / 2, 38 + 22.5, {
      tamanho: 13,
      negrito: true,
      cor: corSobre(cor),
      alinhar: 'centro',
    });
  }
  const direita = [
    `Gerado em ${documento.geradoEm}`,
    documento.plano,
    documento.professorNome ? `Professor: ${documento.professorNome}` : null,
  ].filter((linha): linha is string => linha !== null);
  const larguraDaDireita = Math.min(
    200,
    Math.max(...direita.map((linha) => larguraDoTexto(linha, 9))),
  );
  direita.forEach((linha, i) =>
    tela.texto(cortar(linha, 200, 9), DIREITA, 48 + i * 12, {
      tamanho: 9,
      cor: APAGADO,
      alinhar: 'direita',
    }),
  );
  const xDoTitulo = MARGEM + lado + 10;
  const larguraDoTitulo = DIREITA - larguraDaDireita - 14 - xDoTitulo;
  tela.texto('Acompanhamento', xDoTitulo, 55, { tamanho: 18, negrito: true });
  tela.texto(
    cortar(`${documento.academia.nome} · ${documento.alunoNome}`, larguraDoTitulo, 10),
    xDoTitulo,
    70,
    { tamanho: 10, cor: APAGADO },
  );
  tela.linha(MARGEM, 86, DIREITA, 86, cor, 2);

  // ---------- 1 · Hoje ----------
  let y = 108;
  titulo(tela, '1 · Hoje', y, destaque);
  const espacoDosKpis = 8;
  const larguraDoKpi = (UTIL - espacoDosKpis * 3) / 4;
  documento.kpis.slice(0, 4).forEach((kpi, i) => {
    const x = MARGEM + i * (larguraDoKpi + espacoDosKpis);
    tela.retangulo(x, y + 8, larguraDoKpi, 42, { contorno: BORDA, raio: 6 });
    tela.texto(cortar(kpi.valor, larguraDoKpi - 16, 15, true), x + 9, y + 28, {
      tamanho: 15,
      negrito: true,
      cor: corDoTom(kpi.tom),
    });
    tela.texto(cortar(kpi.rotulo, larguraDoKpi - 16, 8.5), x + 9, y + 42, {
      tamanho: 8.5,
      cor: APAGADO,
    });
  });
  y += 62;
  const larguraDaTabela = (UTIL - 16) / 2;
  const fimDasCargas = tabela(tela, documento.cargas, MARGEM, y, larguraDaTabela);
  const fimDaAvaliacao = tabela(
    tela,
    documento.avaliacao,
    MARGEM + larguraDaTabela + 16,
    y,
    larguraDaTabela,
  );
  y = Math.max(fimDasCargas, fimDaAvaliacao) + 24;

  // ---------- 2 · Objetivo ----------
  titulo(tela, '2 · Objetivo', y, destaque);
  const objetivo = documento.objetivoDoAluno;
  if (objetivo) {
    for (const linha of linhasDoObjetivo(`Objetivo: ${objetivo}`)) {
      y += 15;
      tela.texto(linha, MARGEM, y, { tamanho: 10.5, negrito: true });
    }
    y += 4;
  }
  const fichaTexto = documento.objetivoDaFicha
    ? `Objetivo da ficha: ${documento.objetivoDaFicha}`
    : 'Sem ficha de treino ativa';
  if (documento.meta) {
    const meta = documento.meta;
    for (const linha of quebrar(meta.frase, UTIL, 10.5, true)) {
      y += 15;
      tela.texto(linha, MARGEM, y, { tamanho: 10.5, negrito: true });
    }
    y += 13;
    tela.texto(cortar(fichaTexto, UTIL, 9.5), MARGEM, y, { tamanho: 9.5, cor: APAGADO });
    y += 22;
    tela.texto(`Início ${meta.inicio}`, MARGEM, y, { tamanho: 8.5, cor: APAGADO });
    tela.texto(`Meta ${meta.alvo}`, DIREITA, y, { tamanho: 8.5, cor: APAGADO, alinhar: 'direita' });
    const topoDaBarra = y + 5;
    tela.retangulo(MARGEM, topoDaBarra, UTIL, 10, { preencher: DIVISOR, raio: 5 });
    const fracao = meta.fracao ?? 0;
    if (fracao > 0) {
      tela.retangulo(MARGEM, topoDaBarra, Math.max(10, UTIL * fracao), 10, {
        preencher: cor,
        raio: 5,
      });
    }
    y = topoDaBarra + 23;
    const legenda = meta.hoje
      ? `${meta.hoje} · ${Math.round(fracao * 100)}% do caminho`
      : 'Sem medida atual para comparar';
    const larguraDaLegenda = larguraDoTexto(legenda, 8.5, true);
    const centro = Math.min(
      DIREITA - larguraDaLegenda / 2,
      Math.max(MARGEM + larguraDaLegenda / 2, MARGEM + UTIL * fracao),
    );
    tela.texto(legenda, centro, y, { tamanho: 8.5, negrito: true, alinhar: 'centro' });
    y += 17;
    let x = MARGEM;
    if (meta.ritmo) {
      x += tela.texto(`${meta.ritmo} · `, x, y, { tamanho: 9.5, cor: APAGADO });
    }
    tela.texto(meta.situacao, x, y, { tamanho: 9.5, negrito: true, cor: corDoTom(meta.tom) });
  } else if (documento.metaRestrita) {
    // Meta de gordura, peso ou massa magra: dado de saúde que quem gerou não pode ver.
    y += 15;
    tela.texto('Meta de composição corporal (restrita)', MARGEM, y, {
      tamanho: 10.5,
      negrito: true,
    });
    y += 14;
    tela.texto(cortar(fichaTexto, UTIL, 9.5), MARGEM, y, { tamanho: 9.5, cor: APAGADO });
  } else {
    if (objetivo) {
      // Com o objetivo do aluno no topo, o da ficha vira linha de apoio.
      y += 13;
      tela.texto(cortar(fichaTexto, UTIL, 9.5), MARGEM, y, { tamanho: 9.5, cor: APAGADO });
    } else {
      y += 15;
      tela.texto(cortar(fichaTexto, UTIL, 10.5, true), MARGEM, y, { tamanho: 10.5, negrito: true });
    }
    y += 14;
    tela.texto('Meta mensurável, a combinar com o aluno:', MARGEM, y, {
      tamanho: 9.5,
      cor: APAGADO,
    });
    y += 24;
    tela.texto('Meta:', MARGEM, y, { tamanho: 10 });
    tela.linha(MARGEM + 32, y + 2, DIREITA, y + 2, PAUTA);
    y += 24;
    const partes: [string, number][] = [
      ['Valor inicial:', 150],
      ['Valor alvo:', 150],
    ];
    let x = MARGEM;
    for (const [rotulo, largura] of partes) {
      const usado = tela.texto(rotulo, x, y, { tamanho: 10 });
      tela.linha(x + usado + 4, y + 2, x + largura, y + 2, PAUTA);
      x += largura + 20;
    }
    tela.texto('Prazo: ___/___/______', DIREITA, y, { tamanho: 10, alinhar: 'direita' });
  }
  y += 28;

  // ---------- 3 · Próximos passos ----------
  titulo(tela, '3 · Próximos passos', y, destaque);
  const recuo = 14;
  const linhasDosPassos = documento.passos.map((passo) => quebrar(passo, UTIL - recuo, 10));
  const totalDeLinhas = linhasDosPassos.reduce((soma, linhas) => soma + linhas.length, 0);
  const compacto = totalDeLinhas > 10;
  const tamanho = compacto ? 9 : 10;
  const entrelinha = compacto ? 11.5 : 13.5;
  if (documento.passos.length === 0) {
    y += 15;
    tela.texto('Nenhum passo registrado.', MARGEM, y, { tamanho: 10, cor: APAGADO });
  }
  documento.passos.forEach((passo, i) => {
    const linhas = compacto ? quebrar(passo, UTIL - recuo, tamanho) : (linhasDosPassos[i] ?? []);
    y += entrelinha + 2;
    tela.texto(`${i + 1}.`, MARGEM, y, { tamanho, negrito: true, cor: destaque });
    linhas.forEach((linha, j) => {
      tela.texto(linha, MARGEM + recuo, y + j * entrelinha, { tamanho });
    });
    y += (linhas.length - 1) * entrelinha;
  });

  // Anotações à mão: cinco linhas no espaço que sobra antes das assinaturas.
  const topoDasAssinaturas = 774;
  y += 24;
  titulo(tela, 'Anotações do professor', y, destaque);
  const espacoDasNotas = Math.max(13, Math.min(28, (topoDasAssinaturas - 40 - y) / 5));
  for (let i = 1; i <= 5; i += 1) {
    tela.linha(MARGEM, y + i * espacoDasNotas + 2, DIREITA, y + i * espacoDasNotas + 2, PAUTA);
  }

  // ---------- Assinaturas e rodapé ----------
  const espacoEntre = 24;
  const unidade = (UTIL - espacoEntre * 2) / 5;
  const colunas: [string, number][] = [
    [
      documento.professorNome ? `Professor(a) · ${documento.professorNome}` : 'Professor(a)',
      unidade * 2,
    ],
    [`Aluno(a) · ${documento.alunoNome}`, unidade * 2],
    ['Data ___/___/______', unidade],
  ];
  let x = MARGEM;
  for (const [rotulo, largura] of colunas) {
    tela.linha(x, topoDasAssinaturas, x + largura, topoDasAssinaturas, TINTA, 1);
    tela.texto(cortar(rotulo, largura, 8.5), x + largura / 2, topoDasAssinaturas + 13, {
      tamanho: 8.5,
      cor: APAGADO,
      alinhar: 'centro',
    });
    x += largura + espacoEntre;
  }
  tela.texto(
    'GymOS · documento de acompanhamento · uso interno da academia e do aluno',
    LARGURA / 2,
    ALTURA - 26,
    { tamanho: 8, cor: CLARO, alinhar: 'centro' },
  );

  return montar(tela.conteudo(), documento.academia.logotipo);
}

/** Objetos: catálogo, páginas, duas fontes, a página, o conteúdo e, se houver, o logotipo. */
function montar(
  conteudo: string,
  logotipo: DocumentoDoAcompanhamento['academia']['logotipo'],
): Buffer {
  const fonte = (nome: string): string =>
    `<< /Type /Font /Subtype /Type1 /BaseFont /${nome} /Encoding /WinAnsiEncoding >>`;
  const recursos = logotipo
    ? '/Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 7 0 R >>'
    : '/Font << /F1 3 0 R /F2 4 0 R >>';
  const objetos: Buffer[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [5 0 R] /Count 1 >>',
    fonte('Helvetica'),
    fonte('Helvetica-Bold'),
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LARGURA} ${ALTURA}] /Resources << ${recursos} >> /Contents 6 0 R >>`,
    `<< /Length ${Buffer.byteLength(conteudo, 'latin1')} >>\nstream\n${conteudo}\nendstream`,
  ].map((texto) => Buffer.from(texto, 'latin1'));
  if (logotipo) {
    const comprimido = deflateSync(logotipo.rgb);
    objetos.push(
      Buffer.concat([
        Buffer.from(
          `<< /Type /XObject /Subtype /Image /Width ${logotipo.largura} /Height ${logotipo.altura} ` +
            `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${comprimido.length} >>\nstream\n`,
          'latin1',
        ),
        comprimido,
        Buffer.from('\nendstream', 'latin1'),
      ]),
    );
  }
  const partes: Buffer[] = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
  let tamanho = partes[0]?.length ?? 0;
  const posicoes = objetos.map((objeto, i) => {
    const posicao = tamanho;
    const bloco = Buffer.concat([
      Buffer.from(`${i + 1} 0 obj\n`, 'latin1'),
      objeto,
      Buffer.from('\nendobj\n', 'latin1'),
    ]);
    partes.push(bloco);
    tamanho += bloco.length;
    return posicao;
  });
  const tabelaDeReferencias =
    `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n` +
    posicoes.map((posicao) => `${String(posicao).padStart(10, '0')} 00000 n \n`).join('') +
    `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${tamanho}\n%%EOF\n`;
  partes.push(Buffer.from(tabelaDeReferencias, 'latin1'));
  return Buffer.concat(partes);
}

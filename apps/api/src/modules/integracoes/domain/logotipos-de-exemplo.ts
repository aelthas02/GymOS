/**
 * Logotipos das academias de exemplo do seed (hoje só a Forja Fitness), servidos pelo mesmo caminho
 * permanente do logotipo enviado. Ficam no código porque o armazenamento fake (dev e demonstração)
 * guarda em memória: um logotipo enviado pelo seed sumiria quando a API reiniciasse.
 */
export const ARQUIVO_DO_LOGOTIPO_DA_FORJA = 'f0a6e000-0000-4000-8000-0000000000f1.svg';

/** Bigorna branca sobre o laranja da Forja, sem texto nem referência externa. */
const SVG_DA_FORJA = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
<rect width="128" height="128" rx="28" fill="#E8431F"/>
<path fill="#FFFFFF" d="M24 44h66c0 10 6 16 16 16v8c-12 0-20 4-24 10l4 14h10v10H34V92h10l4-14c-6-4-12-10-14-20H24z"/>
<path fill="#E8431F" d="M58 52h22v6H58z"/>
</svg>`;

export const LOGOTIPOS_DE_EXEMPLO: Readonly<Record<string, Buffer>> = {
  [ARQUIVO_DO_LOGOTIPO_DA_FORJA]: Buffer.from(SVG_DA_FORJA, 'utf8'),
};

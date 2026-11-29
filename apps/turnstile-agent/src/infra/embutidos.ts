import { getAsset, isSea } from 'node:sea';
import pacote from '../../package.json';

// O que o empacotamento (tools/agente/empacotar.mjs) grava dentro do executável. De propósito, não há
// variável de ambiente nem arquivo que troque a chave pública.

const asset = (nome: string): string | null => {
  if (!isSea()) {
    return null;
  }
  try {
    return getAsset(nome, 'utf8').trim() || null;
  } catch {
    return null;
  }
};

export const VERSAO_DO_AGENTE: string = asset('versao') ?? pacote.version;

/** Sem ela (rodando pelo Node), a atualização automática fica desligada. */
export const CHAVE_PUBLICA_DE_ATUALIZACAO: string | null = asset('chave-publica');

// `export *` junto do `"sideEffects": false` do package.json: assim o esbuild leva para o pacote
// inicial só o que o shell usa (tokens de acesso) e deixa máscaras, validadores e @angular/forms
// nas rotas lazy. Com reexportações nomeadas, o barrel inteiro ia para o `main`.
export * from './lib/mensagens';
export * from './lib/validadores';

export * from './lib/mascaras/mascara-base';
export * from './lib/mascaras/documentos';
export * from './lib/mascaras/contato';
export * from './lib/mascaras/numeros';
export * from './lib/mascaras/datas';

export * from './lib/diretivas/utilitarias';
export * from './lib/diretivas/acesso';
export * from './lib/diretivas/erro';

export * from './lib/teclado/keyboard-aware.service';
export * from './lib/teclado/keyboard-safe.directive';

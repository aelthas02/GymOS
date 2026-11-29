import { baixarBlob } from './apresentacao';

/** Gera e baixa um `.xlsx` com a primeira linha em negrito; o gerador só carrega ao baixar. */
export async function baixarPlanilha(
  nome: string,
  linhas: readonly (readonly string[])[],
): Promise<void> {
  const { default: escrever } = await import('write-excel-file/browser');
  const dados = linhas.map((linha, indice) =>
    linha.map((valor) =>
      indice === 0 ? { value: valor, fontWeight: 'bold' as const } : { value: valor },
    ),
  );
  const blob = await escrever(dados, {
    columns: linhas[0]?.map(() => ({ width: 22 })) ?? [],
  }).toBlob();
  baixarBlob(nome, blob);
}

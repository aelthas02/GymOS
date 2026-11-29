import { executarCli } from './interface/cli';

// Agente local da catraca (T24a, ADR-016). Veja o README para parear e rodar contra a API local.
executarCli(process.argv.slice(2)).then(
  (codigo) => {
    // Não força a saída: o que ainda estiver gravando termina primeiro.
    process.exitCode = codigo;
    process.stdin.destroy();
  },
  (erro: unknown) => {
    process.stderr.write(`${erro instanceof Error ? erro.message : String(erro)}\n`);
    process.exitCode = 1;
    process.stdin.destroy();
  },
);

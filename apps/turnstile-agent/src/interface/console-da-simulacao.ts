import { createInterface } from 'node:readline';
import type { Armazem } from '../application/portas';
import type { Leitura } from '../domain/modelos';
import type { CatracaSimulada } from '../infra/catraca-simulada';

// Controle da catraca simulada pelo terminal: sem porta de rede, só quem está no computador usa.

export const AJUDA = `Comandos da catraca simulada:
  face <alunoId|desconhecido> [entrada|saida] [equipamento]
  digital <alunoId|desconhecido> [entrada|saida] [equipamento]
  qr <token> [entrada|saida] [equipamento]
  alunos            primeiros alunos do cache
  equipamentos      lista numerada
  desligar <n>      simula o equipamento sem resposta
  ligar <n>
  status            fila, cache e conexão
  ajuda
  sair
Sem [equipamento] vale o primeiro da lista.`;

export interface ContextoDoConsole {
  catraca: CatracaSimulada;
  armazem: Armazem;
  escrever(texto: string): void;
}

/** Executa uma linha; devolve `false` quando é para sair. */
export async function executarLinha(linha: string, contexto: ContextoDoConsole): Promise<boolean> {
  const { catraca, armazem, escrever } = contexto;
  const [comando = '', ...argumentos] = linha.trim().split(/\s+/);
  const equipamentos = catraca.listar();
  const equipamento = (numero: string | undefined) => equipamentos[Number(numero ?? 1) - 1];

  switch (comando) {
    case '':
      return true;
    case 'face':
    case 'digital':
    case 'qr': {
      const [valor, direcao = 'entrada', numero] = argumentos;
      if (!valor || (direcao !== 'entrada' && direcao !== 'saida')) {
        escrever(AJUDA);
        return true;
      }
      const ponto = { dispositivoId: equipamento(numero)?.id ?? null, direcao } as const;
      const leitura: Leitura =
        comando === 'qr'
          ? { ...ponto, metodo: 'qr_code', token: valor }
          : {
              ...ponto,
              metodo: comando === 'face' ? 'facial' : 'biometria',
              alunoId: valor === 'desconhecido' ? null : valor,
            };
      await catraca.simularLeitura(leitura);
      return true;
    }
    case 'alunos':
      for (const aluno of armazem.alunos(30)) {
        escrever(
          `${aluno.alunoId}  ${aluno.nome ?? '?'}  ${aluno.contrato ?? 'sem contrato'}  atraso: ${aluno.diasDeAtraso}`,
        );
      }
      return true;
    case 'equipamentos': {
      const estados = await catraca.estados();
      equipamentos.forEach((d, i) =>
        escrever(
          `${i + 1}. ${d.nome} (${d.tipo}, ${d.local}) ${estados[i]?.online ? 'ligado' : 'desligado'}`,
        ),
      );
      return true;
    }
    case 'ligar':
    case 'desligar': {
      const alvo = equipamento(argumentos[0]);
      if (alvo) {
        catraca.ligar(alvo.id, comando === 'ligar');
        escrever(`${alvo.nome}: ${comando === 'ligar' ? 'ligado' : 'desligado'}`);
      }
      return true;
    }
    case 'status':
      escrever(JSON.stringify(armazem.situacao()));
      return true;
    case 'sair':
      return false;
    default:
      escrever(AJUDA);
      return true;
  }
}

/** Lê o terminal até `sair`; com a entrada fechada (serviço), o agente segue rodando. */
export function abrirConsole(contexto: ContextoDoConsole, aoSair: () => void): () => void {
  const leitor = createInterface({ input: process.stdin });
  let fila: Promise<unknown> = Promise.resolve();
  leitor.on('line', (linha) => {
    fila = fila.then(async () => {
      try {
        if (!(await executarLinha(linha, contexto))) {
          aoSair();
        }
      } catch (erro) {
        contexto.escrever(String(erro));
      }
    });
  });
  return () => leitor.close();
}

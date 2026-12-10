import { type ComandoDoServidor, type TipoDeBiometria, uuidOuNulo } from '../domain/modelos';
import {
  type Catraca,
  type Diario,
  ErroDaApi,
  type RespostaAoComando,
  type ServidorDoAgente,
  textoDoErro,
} from './portas';

/** Limite da API para a referência; maior que isso não é referência e não é enviado. */
const TAMANHO_MAXIMO_DA_REFERENCIA = 200;
const TENTATIVAS_DE_RESPOSTA = 3;

const comoTipo = (valor: unknown): TipoDeBiometria | null =>
  valor === 'facial' || valor === 'biometria' ? valor : null;

/**
 * Comandos recebidos no batimento: "Testar conexão" (`ping`), "Sincronizar alunos" e o repasse do cadastro e da remoção de
 * face e digital ao equipamento. Para o servidor volta só a referência do cadastro.
 */
export class ExecutorDeComandos {
  constructor(
    private readonly catraca: Catraca,
    private readonly servidor: ServidorDoAgente,
    private readonly diario: Diario,
    private readonly esperaEntreTentativasMs = 2000,
    /** Carga completa do cache; devolve quantos alunos ficaram. */
    private readonly cargaCompleta: (() => Promise<number>) | null = null,
  ) {}

  async executar(comando: ComandoDoServidor): Promise<void> {
    const resposta = await this.resposta(comando);
    this.diario.info('Comando executado', {
      id: comando.id,
      tipo: comando.tipo,
      ok: resposta.ok,
    });
    await this.responder(comando.id, resposta);
  }

  private async resposta(comando: ComandoDoServidor): Promise<RespostaAoComando> {
    try {
      switch (comando.tipo) {
        case 'ping': {
          const teste = await this.catraca.testar(comando.dispositivoId);
          return teste.ok ? { ok: true } : { ok: false, erro: teste.erro.slice(0, 300) };
        }
        case 'cadastrar_biometria':
          return await this.cadastrar(comando);
        case 'remover_biometria':
          return await this.remover(comando);
        case 'sincronizar_alunos':
          return await this.sincronizar();
        default:
          return { ok: false, erro: 'Comando desconhecido nesta versão do agente.' };
      }
    } catch (erro) {
      this.diario.erro('O equipamento falhou no comando', {
        id: comando.id,
        tipo: comando.tipo,
        motivo: textoDoErro(erro),
      });
      // O texto do fabricante pode trazer dado do equipamento: para fora vai um texto fixo.
      return { ok: false, erro: 'Falha no equipamento ao executar o comando.' };
    }
  }

  private async cadastrar(comando: ComandoDoServidor): Promise<RespostaAoComando> {
    const alunoId = uuidOuNulo(comando.dados['alunoId'] as string | undefined);
    const tipo = comoTipo(comando.dados['tipo']);
    const nome = comando.dados['nome'];
    if (!alunoId || !tipo || typeof nome !== 'string') {
      return { ok: false, erro: 'Pedido de cadastro incompleto.' };
    }
    const { referencia } = await this.catraca.cadastrarBiometria({
      alunoId,
      nome,
      tipo,
      dispositivoId: comando.dispositivoId,
    });
    if (referencia.length === 0 || referencia.length > TAMANHO_MAXIMO_DA_REFERENCIA) {
      return { ok: false, erro: 'O equipamento devolveu uma referência inválida.' };
    }
    return { ok: true, referencia };
  }

  private async remover(comando: ComandoDoServidor): Promise<RespostaAoComando> {
    const alunoId = uuidOuNulo(comando.dados['alunoId'] as string | undefined);
    if (!alunoId) {
      return { ok: false, erro: 'Pedido de remoção incompleto.' };
    }
    const referencia = comando.dados['referencia'];
    await this.catraca.removerBiometria({
      alunoId,
      tipo: comoTipo(comando.dados['tipo']),
      referencia: typeof referencia === 'string' ? referencia : null,
      dispositivoId: comando.dispositivoId,
    });
    return { ok: true };
  }

  /** "Sincronizar alunos" do painel: refaz o cache inteiro e conta os alunos. */
  private async sincronizar(): Promise<RespostaAoComando> {
    if (!this.cargaCompleta) {
      return { ok: false, erro: 'Sincronização indisponível nesta versão do agente.' };
    }
    try {
      return { ok: true, alunos: await this.cargaCompleta() };
    } catch (erro) {
      this.diario.erro('A carga completa pedida pelo painel falhou', { motivo: textoDoErro(erro) });
      return { ok: false, erro: 'Não consegui baixar os alunos do servidor.' };
    }
  }

  /** O servidor entrega cada comando uma vez: a resposta insiste um pouco se a conexão falhar. */
  private async responder(comandoId: string, resposta: RespostaAoComando): Promise<void> {
    for (let tentativa = 1; ; tentativa++) {
      try {
        await this.servidor.responderComando(comandoId, resposta);
        return;
      } catch (erro) {
        const status = erro instanceof ErroDaApi ? erro.status : null;
        const definitivo = status !== null && status < 500;
        if (definitivo || tentativa === TENTATIVAS_DE_RESPOSTA) {
          this.diario.aviso('Resposta do comando não entregue', {
            id: comandoId,
            motivo: textoDoErro(erro),
          });
          return;
        }
        await new Promise((fim) => setTimeout(fim, this.esperaEntreTentativasMs * tentativa));
      }
    }
  }
}

import { randomUUID } from 'node:crypto';
import type { DecisaoDeAcesso } from '@gymos/shared-acesso';
import { decidirLeitura, mensagemDaDecisao, usaChaveDesconhecida } from '../domain/decisao';
import { type Leitura, type RegistroDeAcesso, uuidOuNulo } from '../domain/modelos';
import { type Armazem, type Catraca, type Diario, type Relogio, textoDoErro } from './portas';

export const MENSAGEM_SEM_AUTORIZACAO = 'Agente sem autorização. Chame a recepção.';
export const MENSAGEM_DE_FALHA = 'Não foi possível registrar o acesso. Chame a recepção.';

/** A catraca não espera a rede mais que isto por uma chave nova do QR. */
const ESPERA_PELAS_CHAVES_MS = 3000;
/** Um QR qualquer com chave inventada não vira uma enxurrada de pedidos ao servidor. */
const INTERVALO_ENTRE_BUSCAS_DE_CHAVES_MS = 5000;

export interface ResultadoDoAtendimento {
  liberado: boolean;
  mensagem: string;
  nome: string | null;
  /** Nulo quando nada foi gravado. */
  registro: RegistroDeAcesso | null;
}

interface Preparo {
  decisao: DecisaoDeAcesso;
  nome: string | null;
  registro: RegistroDeAcesso | null;
}

/**
 * Cada leitura do equipamento: decide pelo cache local, grava (nonce do QR, passagem e fila) e só então
 * comanda a catraca. Com ou sem internet o caminho é o mesmo.
 */
export class AtendimentoDeLeituras {
  private ultimaBuscaDeChaves = 0;

  constructor(
    private readonly armazem: Armazem,
    private readonly catraca: Catraca,
    private readonly relogio: Relogio,
    private readonly diario: Diario,
    private readonly buscarChaves: () => Promise<void>,
  ) {}

  async atender(leitura: Leitura): Promise<ResultadoDoAtendimento> {
    if (leitura.metodo === 'qr_code') {
      await this.trazerChaveNova(leitura.token);
    }
    let preparo: Preparo | 'sem_autorizacao';
    try {
      preparo = this.armazem.transacao(() => this.decidirEGravar(leitura));
    } catch (erro) {
      this.diario.erro('Falha ao decidir ou gravar a leitura', { motivo: textoDoErro(erro) });
      // Sem registro não há nonce consumido nem histórico: a entrada fica fechada. Sair, quem já está
      // dentro sempre pode.
      return this.concluir(leitura, leitura.direcao === 'saida', MENSAGEM_DE_FALHA, null, null);
    }
    if (preparo === 'sem_autorizacao') {
      this.diario.erro('Entrada negada: a API recusou a credencial do agente. Pareie de novo.');
      return this.concluir(leitura, false, MENSAGEM_SEM_AUTORIZACAO, null, null);
    }
    const { decisao, registro, nome } = preparo;
    this.diario.info('Acesso', {
      alunoId: registro?.alunoId ?? null,
      metodo: leitura.metodo,
      direcao: leitura.direcao,
      resultado: decisao.resultado,
      motivo: decisao.resultado === 'negado' ? decisao.motivo : null,
      idDeOrigem: registro?.idDeOrigem ?? null,
    });
    return this.concluir(
      leitura,
      decisao.resultado !== 'negado',
      mensagemDaDecisao(decisao),
      nome,
      registro,
    );
  }

  /** Com internet, traz a chave que falta; sem ela, decide com o que tem. */
  private async trazerChaveNova(token: string): Promise<void> {
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    try {
      const academia = this.armazem.academia();
      const agora = this.relogio.local().getTime();
      if (
        !academia ||
        Math.abs(agora - this.ultimaBuscaDeChaves) < INTERVALO_ENTRE_BUSCAS_DE_CHAVES_MS ||
        !usaChaveDesconhecida(token, academia, this.relogio.agora())
      ) {
        return;
      }
      this.ultimaBuscaDeChaves = agora;
      await Promise.race([
        this.buscarChaves(),
        new Promise<void>((fim) => (temporizador = setTimeout(fim, ESPERA_PELAS_CHAVES_MS))),
      ]);
    } catch (erro) {
      this.diario.aviso('Não busquei a chave nova do QR', { motivo: textoDoErro(erro) });
    } finally {
      clearTimeout(temporizador);
    }
  }

  /** Síncrono: duas leituras simultâneas nunca decidem sobre o mesmo histórico. */
  private decidirEGravar(leitura: Leitura): Preparo | 'sem_autorizacao' {
    if (this.armazem.credencialRecusada() && leitura.direcao === 'entrada') {
      return 'sem_autorizacao';
    }
    const academia = this.armazem.academia();
    const agora = this.relogio.agora();
    const { decisao, alunoId, aluno, qrNonce } = decidirLeitura(
      leitura,
      {
        academia,
        regras: this.armazem.regras(),
        aluno: (id) => this.armazem.aluno(id),
        passagens: (id) => this.armazem.passagens(id),
        nonces: this.armazem.nonces,
      },
      agora,
    );
    if (!academia) {
      // Antes da primeira carga tudo é negado e não há academia a que atribuir o acesso.
      return { decisao, nome: null, registro: null };
    }
    const idDoAluno = uuidOuNulo(alunoId);
    const dispositivoId = uuidOuNulo(leitura.dispositivoId);
    const registro: RegistroDeAcesso = {
      idDeOrigem: randomUUID(),
      alunoId: idDoAluno,
      metodo: leitura.metodo,
      direcao: leitura.direcao,
      resultado: decisao.resultado,
      motivo: decisao.resultado === 'negado' ? decisao.motivo : null,
      modalidade: leitura.modalidade?.slice(0, 60) ?? null,
      dispositivoId,
      registradoEm: agora.toISOString(),
      qrNonce: idDoAluno === null ? null : qrNonce,
    };
    const dispositivo = this.armazem.dispositivos().find((d) => d.id === dispositivoId);
    this.armazem.enfileirar({
      tenantId: academia.tenantId,
      unidadeId: dispositivo?.unidadeId ?? null,
      registro,
    });
    if (decisao.resultado !== 'negado' && alunoId !== null) {
      this.armazem.registrarPassagem({ ...registro, alunoId });
    }
    return { decisao, nome: aluno?.nome ?? null, registro };
  }

  private async concluir(
    leitura: Leitura,
    liberado: boolean,
    mensagem: string,
    nome: string | null,
    registro: RegistroDeAcesso | null,
  ): Promise<ResultadoDoAtendimento> {
    try {
      await (liberado
        ? this.catraca.liberar(leitura.dispositivoId, leitura.direcao, mensagem)
        : this.catraca.negar(leitura.dispositivoId, mensagem));
    } catch (erro) {
      this.diario.erro('A catraca não aceitou o comando', { motivo: textoDoErro(erro) });
      if (liberado && registro) {
        // A pessoa não passou: sem desfazer, o anti-passback barraria a nova tentativa.
        this.armazem.desfazerPassagem(registro.idDeOrigem);
      }
    }
    return { liberado, mensagem, nome, registro };
  }
}

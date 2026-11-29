import {
  type ConfiguracaoDeAcesso,
  type DecisaoDeAcesso,
  type PassagemLiberada,
  type RegistroDeNonces,
  avaliarAcesso,
  motivoDeNegacaoDoQr,
  rotuloDoMotivo,
  validarQrOffline,
  verificarQr,
} from '@gymos/shared-acesso';
import type { AlunoEmCache, ChavesDaAcademia, Leitura } from './modelos';

// Decisão offline (T24a, ADR-016): as regras são as de `@gymos/shared-acesso`, as mesmas da API. Aqui
// só se reúnem os fatos do cache local, como o `Acessos.decidir` do servidor faz com o banco.

/** O que o agente sabe agora, lido do cache local. */
export interface FatosLocais {
  /** Nulos antes da primeira carga. */
  academia: ChavesDaAcademia | null;
  regras: ConfiguracaoDeAcesso | null;
  aluno(alunoId: string): AlunoEmCache | null;
  /** Passagens liberadas do aluno guardadas neste agente (ao menos a semana corrente). */
  passagens(alunoId: string): readonly PassagemLiberada[];
  /** Nonces de QR já usados neste agente; `marcar` precisa gravar em disco. */
  nonces: RegistroDeNonces;
}

export interface DecisaoDaLeitura {
  decisao: DecisaoDeAcesso;
  alunoId: string | null;
  aluno: AlunoEmCache | null;
  /** Preenchido quando esta leitura consumiu o QR. */
  qrNonce: string | null;
}

type QrConferido =
  | { ok: true; alunoId: string; nonce: string }
  | { ok: false; alunoId: string | null; decisao: DecisaoDeAcesso };

/** Assinatura, academia, validade e uso único; só um QR aceito consome o nonce. */
function conferirQr(token: string, fatos: FatosLocais, agora: Date): QrConferido {
  if (!fatos.academia) {
    return { ok: false, alunoId: null, decisao: { resultado: 'negado', motivo: 'qr_invalido' } };
  }
  const conferencia = {
    chavesPublicas: fatos.academia.chaves,
    tenantId: fatos.academia.tenantId,
    agora,
  };
  const resultado = validarQrOffline(token, { ...conferencia, nonces: fatos.nonces });
  if (resultado.ok) {
    return { ok: true, alunoId: resultado.qr.alunoId, nonce: resultado.qr.nonce };
  }
  // Como no servidor: no QR repetido sabe-se de quem era; nos outros recusados, não.
  const repetido = resultado.motivo === 'ja_usado' ? verificarQr(token, conferencia) : null;
  return {
    ok: false,
    alunoId: repetido?.ok ? repetido.qr.alunoId : null,
    decisao: { resultado: 'negado', motivo: motivoDeNegacaoDoQr(resultado.motivo) },
  };
}

/**
 * O QR foi assinado por uma chave que o agente ainda não tem (a primeira da academia ou uma troca):
 * vale a pena buscar as chaves antes de decidir. Não consome o nonce.
 */
export function usaChaveDesconhecida(
  token: string,
  academia: ChavesDaAcademia,
  agora: Date,
): boolean {
  const resultado = verificarQr(token, {
    chavesPublicas: academia.chaves,
    tenantId: academia.tenantId,
    agora,
  });
  return !resultado.ok && resultado.motivo === 'chave_desconhecida';
}

export function decidirLeitura(
  leitura: Leitura,
  fatos: FatosLocais,
  agora: Date,
): DecisaoDaLeitura {
  let alunoId: string | null;
  let qrNonce: string | null = null;
  if (leitura.metodo === 'qr_code') {
    const qr = conferirQr(leitura.token, fatos, agora);
    if (!qr.ok) {
      return {
        decisao: qr.decisao,
        alunoId: qr.alunoId,
        aluno: qr.alunoId === null ? null : fatos.aluno(qr.alunoId),
        qrNonce: null,
      };
    }
    alunoId = qr.alunoId;
    qrNonce = qr.nonce;
  } else {
    alunoId = leitura.alunoId;
  }

  const aluno = alunoId === null ? null : fatos.aluno(alunoId);
  if (!aluno || !fatos.regras) {
    return {
      decisao: { resultado: 'negado', motivo: 'aluno_nao_encontrado' },
      alunoId,
      aluno: null,
      qrNonce,
    };
  }
  return {
    decisao: avaliarAcesso({
      direcao: leitura.direcao,
      instante: agora,
      modalidade: leitura.modalidade ?? null,
      contrato: aluno.contrato,
      diasDeAtraso: aluno.diasDeAtraso,
      modalidadesDoPlano: aluno.modalidadesDoPlano,
      acessosPorSemana: aluno.acessosPorSemana,
      passagens: fatos.passagens(aluno.alunoId),
      configuracao: fatos.regras,
    }),
    alunoId,
    aluno,
    qrNonce,
  };
}

/** O texto que o visor da catraca mostra. */
export function mensagemDaDecisao(decisao: DecisaoDeAcesso): string {
  switch (decisao.resultado) {
    case 'liberado':
      return 'Acesso liberado';
    case 'tolerancia':
      return 'Liberado na tolerância';
    case 'negado':
      return rotuloDoMotivo(decisao.motivo);
  }
}

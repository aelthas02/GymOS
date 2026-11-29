import { Injectable } from '@nestjs/common';
import { Mensageria } from '../../integracoes/application/mensageria';
import { type MotivoDaRecusa, TEXTO_DO_MOTIVO } from '../../integracoes/domain/mensagens';
import { type Executor, AutoriaDoAcesso } from './autoria';
import { NaoEncontradoError } from './erros';
import { AlunosParaAcesso, RepositorioDeAlertas } from './portas';

export type ResultadoDoContato =
  | { enviada: true; motivo: null; motivoTexto: null }
  | { enviada: false; motivo: MotivoDaRecusa; motivoTexto: string };

const MENSAGENS = {
  sem_treinar:
    'Olá, {nome}! Faz um tempo que você não aparece para treinar. Que tal voltar esta semana?',
  queda: 'Olá, {nome}! Sua frequência caiu nas últimas semanas. Podemos ajudar a retomar?',
  nenhum: 'Olá, {nome}! Como estão os treinos? Conte com a gente se precisar de ajuda.',
} as const;

/**
 * "WhatsApp" da frequência por aluno (T23c). Chamar quem sumiu é mensagem de **marketing**: a
 * Mensageria só envia a quem aceitou (`Consentimentos.elegivel`) e grava a recusa. A recusa não é
 * erro: volta com o motivo para a tela explicar.
 */
@Injectable()
export class ContatoDeFrequencia {
  constructor(
    private readonly alunos: AlunosParaAcesso,
    private readonly alertas: RepositorioDeAlertas,
    private readonly mensageria: Mensageria,
    private readonly autoria: AutoriaDoAcesso,
  ) {}

  async enviarWhatsapp(executor: Executor, alunoId: string): Promise<ResultadoDoContato> {
    const nome = (await this.alunos.resumos([alunoId])).get(alunoId)?.nome;
    if (nome === undefined) {
      throw new NaoEncontradoError('Aluno');
    }
    const tipos = new Set(
      (await this.alertas.abertos())
        .filter((alerta) => alerta.alunoId === alunoId)
        .map((alerta) => alerta.tipo),
    );
    const resultado = await this.mensageria.enviar({
      alunoId,
      finalidade: 'marketing',
      contexto: 'marketing',
      canal: 'whatsapp',
      modelo: tipos.has('sem_treinar')
        ? MENSAGENS.sem_treinar
        : tipos.has('queda')
          ? MENSAGENS.queda
          : MENSAGENS.nenhum,
    });
    if (!resultado.enviada) {
      return {
        enviada: false,
        motivo: resultado.motivo,
        motivoTexto: TEXTO_DO_MOTIVO[resultado.motivo],
      };
    }
    await this.autoria.registrar(executor, {
      acao: 'enviou-mensagem-de-frequencia',
      detalhe: nome,
    });
    return { enviada: true, motivo: null, motivoTexto: null };
  }
}

import { Injectable } from '@nestjs/common';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { RepositorioDeAlunos, RepositorioDeContratos } from '../../alunos/application/portas';
import { Notificador } from '../../avisos/application/notificador';
import { RepositorioDeFuncionarios } from '../../funcionarios/application/portas';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { Treinos } from '../../treinos/application/treinos';
import { diasDoChipDeValidade } from '../../treinos/domain/ficha';
import { type SinaisDoAluno, sinaisDoAluno, validarMensagem } from '../domain/meus-alunos';
import { AcompanhamentoDoAluno, type Leitor, type MetaComProgresso } from './acompanhamento';
import { NaoEncontradoError } from './erros';

/** Quantos alunos têm o desempenho calculado ao mesmo tempo. */
const ALUNOS_POR_LOTE = 5;
/** Filtro "todos os professores". */
export const TODOS = 'todos';

/** Quem pede a lista: `veEquipe` (Gerente, Administrador) escolhe o professor; os demais veem os seus. */
export interface LeitorDosAlunos extends Leitor {
  veEquipe: boolean;
}

export interface AlunoDoProfessor {
  id: string;
  nome: string;
  professorId: string | null;
  planoNome: string | null;
  indice: { atual: number; semanas: number[] };
  sinais: SinaisDoAluno;
  ultimoTreino: DataCivil | null;
  frequencia: { feitos: number; meta: number | null; percentual: number };
  ficha: { nome: string; validaAte: DataCivil | null; venceEmDias: number | null } | null;
  meta: MetaComProgresso | null;
  metaRestrita: boolean;
}

export interface PainelDosMeusAlunos {
  hoje: DataCivil;
  /** O professor da lista; nulo em "todos" (só para quem vê a equipe). */
  professorId: string | null;
  /** Quem pede é professor (funcionário com o usuário da sessão). */
  souProfessor: boolean;
  podeEscolherProfessor: boolean;
  professores: { id: string; nome: string }[];
  alunos: AlunoDoProfessor[];
}

/**
 * Meus alunos (painel do professor): os alunos com contrato vigente vinculados ao professor (o do
 * cadastro; sem ele, o da ficha em andamento), com o índice de desempenho, a tendência, os dias sem
 * treinar, a frequência contra a meta, a ficha e a meta. Tudo vem do desempenho dos Treinos e da meta
 * do acompanhamento: nenhuma regra é recalculada aqui.
 */
@Injectable()
export class MeusAlunos {
  constructor(
    private readonly treinos: Treinos,
    private readonly acompanhamento: AcompanhamentoDoAluno,
    private readonly alunos: RepositorioDeAlunos,
    private readonly contratos: RepositorioDeContratos,
    private readonly funcionarios: RepositorioDeFuncionarios,
    private readonly notificador: Notificador,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  /**
   * `filtro` (um professor ou `todos`) só vale para quem vê a equipe; sem ele, o professor da sessão
   * (se for um) ou, para quem vê a equipe, todos.
   */
  async painel(leitor: LeitorDosAlunos, filtro: string | null): Promise<PainelDosMeusAlunos> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const equipe = await this.funcionarios.ativosPorCargo(['professor']);
    const eu = equipe.find((funcionario) => funcionario.usuarioId === leitor.usuarioId) ?? null;
    const escolhido = leitor.veEquipe ? filtro : null;
    const alvo = escolhido === TODOS ? null : (escolhido ?? eu?.id ?? null);
    const base = {
      hoje,
      professorId: alvo,
      souProfessor: eu !== null,
      podeEscolherProfessor: leitor.veEquipe,
      professores: equipe.map(({ id, nome }) => ({ id, nome })),
    };
    // Sem ser professor nem ver a equipe, não há "meus alunos".
    if (!alvo && !leitor.veEquipe) {
      return { ...base, alunos: [] };
    }
    const [vigentes, pelaFicha] = await Promise.all([
      this.alunos.vigentesComProfessor(),
      this.treinos.professoresDasFichas(),
    ]);
    const vinculados = vigentes
      .map((aluno) => ({
        ...aluno,
        professorId: aluno.professorId ?? pelaFicha.get(aluno.id) ?? null,
      }))
      .filter((aluno) => !alvo || aluno.professorId === alvo);
    const planos = await this.contratos.nomesDosPlanosVigentes(vinculados.map((aluno) => aluno.id));
    const alunos: AlunoDoProfessor[] = [];
    for (let i = 0; i < vinculados.length; i += ALUNOS_POR_LOTE) {
      const lote = vinculados.slice(i, i + ALUNOS_POR_LOTE);
      alunos.push(
        ...(await Promise.all(
          lote.map((aluno) => this.doAluno(aluno, planos.get(aluno.id) ?? null, leitor, hoje)),
        )),
      );
    }
    return { ...base, alunos };
  }

  /** "Falar com o aluno": aviso no app (com push) com o texto de quem envia. */
  async enviarMensagem(executor: Executor, alunoId: string, texto: string): Promise<void> {
    const mensagem = validarMensagem(texto);
    const nome = await this.alunos.nome(alunoId);
    if (nome === null) {
      throw new NaoEncontradoError('Aluno');
    }
    const equipe = await this.funcionarios.ativosPorCargo([]);
    const autor = equipe.find((funcionario) => funcionario.usuarioId === executor.usuarioId);
    await this.notificador.notificar({
      destinatario: { tipo: 'aluno', id: alunoId },
      tipo: 'comunicado',
      titulo: autor ? `Mensagem de ${autor.nome.split(' ')[0]}` : 'Mensagem da academia',
      texto: mensagem,
      link: '/treino',
      push: true,
    });
    await this.atividade.registrar(executor, { acao: 'enviou-mensagem-ao-aluno', detalhe: nome });
  }

  private async doAluno(
    aluno: { id: string; nome: string; professorId: string | null },
    planoNome: string | null,
    leitor: Leitor,
    hoje: DataCivil,
  ): Promise<AlunoDoProfessor> {
    const [desempenho, ficha] = await Promise.all([
      this.treinos.desempenho(aluno.id),
      this.treinos.fichaAtivaDoAluno(aluno.id),
    ]);
    const { meta, restrita } = await this.acompanhamento.metaComDesempenho(
      aluno.id,
      leitor,
      desempenho,
    );
    return {
      ...aluno,
      planoNome,
      indice: {
        atual: desempenho.indice.atual,
        semanas: desempenho.indice.semanas.map((semana) => semana.valor),
      },
      sinais: sinaisDoAluno({
        hoje,
        ultimoTreino: desempenho.ultimoTreino,
        semanas: desempenho.indice.semanas,
      }),
      ultimoTreino: desempenho.ultimoTreino,
      frequencia: desempenho.mes,
      ficha: ficha
        ? {
            nome: ficha.nome,
            validaAte: ficha.validaAte,
            venceEmDias: diasDoChipDeValidade(ficha, hoje),
          }
        : null,
      meta,
      metaRestrita: restrita,
    };
  }
}

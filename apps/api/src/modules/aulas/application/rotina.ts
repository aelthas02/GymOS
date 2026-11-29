import { Injectable } from '@nestjs/common';
import { minutoDoDiaEmSaoPaulo } from '@gymos/shared-acesso';
import { FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { acontece, horarioDaTela, instanteEmSaoPaulo } from '../domain/aula';
import { AgendaDasAulas, type ItemDaAgenda } from './agenda';
import { agruparPor } from './agrupar';
import { AvisosDasAulas } from './avisos';
import {
  ProfessoresDasAulas,
  RepositorioDeAulas,
  RepositorioDeConfiguracaoDeAulas,
  RepositorioDeOcorrencias,
} from './portas';
import { Reservas } from './reservas';

/** O resumo ao professor sai a partir das 05:00 de São Paulo, antes da primeira aula. */
export const MINUTO_DO_RESUMO = 5 * 60;

/**
 * O que o tempo faz com as aulas de uma academia, a cada minuto, em `runAsTenant`: expira as vagas
 * chamadas e não confirmadas, cria as ocorrências do dia, fecha a presença e manda o resumo ao
 * professor. Tudo é idempotente: rodar de novo não repete o efeito. O lembrete antes da aula é
 * agendado na própria reserva (`notificarEm`).
 */
@Injectable()
export class ManutencaoDasAulas {
  constructor(
    private readonly aulas: RepositorioDeAulas,
    private readonly ocorrencias: RepositorioDeOcorrencias,
    private readonly configuracoes: RepositorioDeConfiguracaoDeAulas,
    private readonly professores: ProfessoresDasAulas,
    private readonly agenda: AgendaDasAulas,
    private readonly reservas: Reservas,
    private readonly avisos: AvisosDasAulas,
    private readonly relogio: Relogio,
  ) {}

  async executar(): Promise<void> {
    await this.reservas.expirarConfirmacoes();
    await this.materializarHoje();
    await this.reservas.fecharPresencas();
    await this.resumoDiario();
  }

  /** A aula sem nenhuma reserva também conta na ocupação e fecha a presença. */
  private async materializarHoje(): Promise<void> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const doDia = (await this.aulas.todas()).filter(
      (aula) => !aula.excluidaEm && acontece(aula, hoje),
    );
    await this.ocorrencias.materializar(
      doDia.map((aula) => ({
        aulaId: aula.id,
        data: hoje,
        inicio: instanteEmSaoPaulo(hoje, aula.horario),
      })),
    );
  }

  /** "Resumo diário ao professor": os alunos reservados nas aulas de hoje, uma vez por dia. */
  async resumoDiario(): Promise<number> {
    const config = await this.configuracoes.obter();
    if (
      !config.resumoDiarioAoProfessor ||
      minutoDoDiaEmSaoPaulo(this.relogio.agora()) < MINUTO_DO_RESUMO ||
      !(await this.configuracoes.marcarResumoDoDia(this.relogio.hojeEm(FUSO_PADRAO)))
    ) {
      return 0;
    }
    const porProfessor = agruparPor(
      (await this.agenda.hoje()).filter((item) => item.professor !== null),
      (item: ItemDaAgenda) => item.professor?.id ?? '',
    );
    let enviados = 0;
    for (const [professorId, itens] of porProfessor) {
      const usuarioId = await this.professores.usuarioDo(professorId);
      if (usuarioId) {
        const texto = itens
          .map(
            (item) =>
              `${horarioDaTela(item.horario)} ${item.aula.nome}: ${item.ocupadas} de ${item.aula.vagas}`,
          )
          .join('; ');
        await this.avisos.resumoAoProfessor(usuarioId, `${texto}.`);
        enviados += 1;
      }
    }
    return enviados;
  }
}

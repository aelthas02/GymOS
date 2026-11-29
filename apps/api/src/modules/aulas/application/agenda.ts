import { Injectable } from '@nestjs/common';
import { somarDias } from '../../alunos/domain/datas';
import { type DataCivil, dataCivilEm, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { acontece, type Aula, datasDaAula, instanteEmSaoPaulo } from '../domain/aula';
import { contarOcupadas } from '../domain/reserva';
import { agruparPor } from './agrupar';
import {
  type Ocorrencia,
  ProfessoresDasAulas,
  RepositorioDeAulas,
  RepositorioDeOcorrencias,
  RepositorioDeReservas,
  type Reserva,
} from './portas';
import { professorDoDia } from './reservas';

/** Uma aula num dia, com a linha da ocorrência (se já existe) e as reservas dela. */
export interface ItemDaAgenda {
  aula: Aula;
  data: DataCivil;
  /** `HH:MM` de São Paulo. */
  horario: string;
  inicio: Date;
  ocorrencia: Ocorrencia | null;
  reservas: Reserva[];
  ocupadas: number;
  /** Professor ativo do dia; nulo é "aula sem professor". */
  professor: { id: string; nome: string } | null;
}

export const horarioEmSaoPaulo = (instante: Date): string =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO_PADRAO,
    hour: '2-digit',
    minute: '2-digit',
  }).format(instante);

export const primeiroNome = (nome: string): string => nome.trim().split(/\s+/)[0] ?? nome;

@Injectable()
export class AgendaDasAulas {
  constructor(
    private readonly aulas: RepositorioDeAulas,
    private readonly ocorrencias: RepositorioDeOcorrencias,
    private readonly reservas: RepositorioDeReservas,
    private readonly professores: ProfessoresDasAulas,
    private readonly relogio: Relogio,
  ) {}

  /** As aulas de cada dia entre `de` e `ate` (inclusive), por dia e horário. */
  async entre(de: DataCivil, ate: DataCivil): Promise<ItemDaAgenda[]> {
    const todas = await this.aulas.todas();
    const linhas = await this.ocorrencias.doPeriodo(de, ate);
    const reservas = await this.reservas.dasOcorrencias(linhas.map((linha) => linha.id));
    const ativos = new Map((await this.professores.ativos()).map((p) => [p.id, p]));
    const porOcorrencia = agruparPor(reservas, (reserva) => reserva.ocorrenciaId);
    const agora = this.relogio.agora();

    const itens: ItemDaAgenda[] = [];
    for (const aula of todas) {
      const daAula = new Map(
        linhas.filter((linha) => linha.aulaId === aula.id).map((linha) => [linha.data, linha]),
      );
      const criadaEm = dataCivilEm(aula.criadoEm, FUSO_PADRAO);
      const datas = new Set<DataCivil>([...datasDaAula(aula, de, ate), ...daAula.keys()]);
      for (const data of datas) {
        const ocorrencia = daAula.get(data) ?? null;
        const doDia = ocorrencia ? (porOcorrencia.get(ocorrencia.id) ?? []) : [];
        const ocupadas = contarOcupadas(doDia);
        const inicio = ocorrencia?.inicio ?? instanteEmSaoPaulo(data, aula.horario);
        const passou = inicio.getTime() <= agora.getTime();
        // Dia que saiu da grade (aula editada) só fica no histórico, e só se teve gente.
        const naGrade = acontece(aula, data) ? !!ocorrencia || data >= criadaEm : false;
        if (!naGrade && !(passou && ocupadas > 0)) {
          continue;
        }
        if (aula.excluidaEm && inicio.getTime() >= aula.excluidaEm.getTime()) {
          continue;
        }
        const professorId = professorDoDia(aula, ocorrencia);
        itens.push({
          aula,
          data,
          horario: horarioEmSaoPaulo(inicio),
          inicio,
          ocorrencia,
          reservas: doDia,
          ocupadas,
          professor: (professorId ? ativos.get(professorId) : undefined) ?? null,
        });
      }
    }
    return itens.sort(
      (a, b) =>
        a.inicio.getTime() - b.inicio.getTime() || a.aula.nome.localeCompare(b.aula.nome, 'pt-BR'),
    );
  }

  hoje(): Promise<ItemDaAgenda[]> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    return this.entre(hoje, hoje);
  }

  /** Próximas aulas (que ainda não terminaram) sem professor, de hoje até daqui a 6 dias. */
  async semProfessorNosProximosDias(): Promise<ItemDaAgenda[]> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const agora = this.relogio.agora().getTime();
    return (await this.entre(hoje, somarDias(hoje, 6))).filter(
      (item) =>
        item.professor === null &&
        item.inicio.getTime() + item.aula.duracaoMinutos * 60_000 > agora,
    );
  }
}

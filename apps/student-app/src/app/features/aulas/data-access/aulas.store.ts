import { computed, inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { firstValueFrom, forkJoin } from 'rxjs';
import { diaEmSaoPaulo } from '../../../core/datas';
import { mensagemDaRecusa } from '../../../core/mensagem-da-api';
import { criarRecurso } from '../../../core/recurso';

export type Aula = Schemas['AulaDoAppDto'];

const TODAS = 'Todas';
const LUTAS = 'Lutas';
const UM_DIA_MS = 86_400_000;
const DIAS_NA_FAIXA = 14;
const NOMES_DOS_DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** A segunda da semana de um dia (AAAA-MM-DD), em milissegundos. */
function segundaDe(dia: string): number {
  const base = Date.parse(dia);
  return base - ((new Date(base).getUTCDay() + 6) % 7) * UM_DIA_MS;
}

interface DiaDaFaixa {
  data: string;
  nome: string;
  numero: string;
  /** Sábado: o último chip da semana. */
  fimDaSemana: boolean;
}

/** Da segunda desta semana em diante, sem os domingos (a não ser o de hoje). */
function faixaDeDias(hoje: string): DiaDaFaixa[] {
  const segunda = segundaDe(hoje);
  return Array.from({ length: DIAS_NA_FAIXA }, (_, i) => new Date(segunda + i * UM_DIA_MS))
    .map((dia) => ({ data: dia.toISOString().slice(0, 10), semana: dia.getUTCDay() }))
    .filter(({ data, semana }) => semana !== 0 || data === hoje)
    .map(({ data, semana }) => ({
      data,
      nome: NOMES_DOS_DIAS[semana] ?? '',
      numero: data.slice(8),
      fimDaSemana: semana === 6,
    }));
}

const filtroDa = (aula: Aula): string => (aula.modalidade === 'luta' ? LUTAS : aula.nome);

@Injectable()
export class AulasStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly hoje = diaEmSaoPaulo(new Date());
  readonly dias = faixaDeDias(this.hoje);
  readonly dia = signal(this.hoje);
  private readonly filtroEscolhido = signal(TODAS);
  readonly ocupado = signal(false);
  readonly recado = signal<{ texto: string; erro: boolean } | null>(null);

  readonly recurso = criarRecurso(() =>
    forkJoin({
      doDia: this.api.get('/api/app/aulas', { consulta: { data: this.dia() } }),
      reservas: this.api.get('/api/app/aulas/reservas'),
    }),
  );

  /** Os dados na mão podem ser do dia anterior enquanto o novo carrega. */
  private readonly doDia = computed(() => {
    const dados = this.recurso.dados()?.doDia;
    return dados?.data === this.dia() ? dados : null;
  });

  readonly carregandoODia = computed(() => this.doDia() === null);
  readonly bloqueadoAte = computed(() => this.doDia()?.bloqueadoAte ?? null);

  readonly filtros = computed(() => [TODAS, ...new Set((this.doDia()?.aulas ?? []).map(filtroDa))]);

  /** O filtro vale entre os dias; num dia sem a modalidade, mostra todas. */
  readonly filtro = computed(() =>
    this.filtros().includes(this.filtroEscolhido()) ? this.filtroEscolhido() : TODAS,
  );

  readonly aulas = computed(() => {
    const filtro = this.filtro();
    return (this.doDia()?.aulas ?? []).filter(
      (aula) => filtro === TODAS || filtroDa(aula) === filtro,
    );
  });

  /** Reservas e filas da semana de hoje (a API só devolve as que ainda vão acontecer). */
  readonly reservasDaSemana = computed(
    () =>
      this.recurso.dados()?.doDia.reservasNaSemana ??
      (this.recurso.dados()?.reservas ?? []).filter(
        (reserva) => segundaDe(reserva.data) === segundaDe(this.hoje),
      ).length,
  );

  readonly cancelarAteHoras = computed(
    () => this.recurso.dados()?.doDia.cancelarSemPenalidadeHoras ?? null,
  );

  filtrar(filtro: string): void {
    this.filtroEscolhido.set(filtro);
  }

  async escolherDia(data: string): Promise<void> {
    this.dia.set(data);
    this.recado.set(null);
    await this.recurso.carregar();
    if (!this.carregandoODia()) {
      return;
    }
    if (data === this.dia()) {
      this.recado.set({ texto: 'Não foi possível carregar este dia. Tente de novo.', erro: true });
    } else {
      // A resposta de um dia já trocado chegou por último: busca o dia atual de novo.
      await this.recurso.carregar();
    }
  }

  reservar(aula: Aula): Promise<void> {
    return this.executar(async () => {
      const reserva = await firstValueFrom(
        this.api.post('/api/app/aulas/{id}/ocorrencias/{data}/reserva', undefined as never, {
          caminho: { id: aula.aulaId, data: aula.data },
        }),
      );
      return reserva.situacao === 'na_fila'
        ? `A aula lotou: você está na fila, na posição ${reserva.posicaoNaFila ?? '-'}.`
        : `Vaga reservada em ${aula.nome}.`;
    });
  }

  confirmar(reservaId: string): Promise<void> {
    return this.executar(async () => {
      await firstValueFrom(
        this.api.post('/api/app/aulas/reservas/{id}/confirmar', undefined as never, {
          caminho: { id: reservaId },
        }),
      );
      return 'Vaga confirmada.';
    });
  }

  cancelar(reservaId: string): Promise<void> {
    return this.executar(async () => {
      const { geraFalta } = await firstValueFrom(
        this.api.delete('/api/app/aulas/reservas/{id}', { caminho: { id: reservaId } }),
      );
      return geraFalta ? 'Reserva cancelada fora do prazo: contou como falta.' : 'Cancelado.';
    });
  }

  private async executar(acao: () => Promise<string>): Promise<void> {
    if (this.ocupado()) {
      return;
    }
    this.ocupado.set(true);
    this.recado.set(null);
    try {
      this.recado.set({ texto: await acao(), erro: false });
    } catch (erro) {
      this.recado.set({ texto: mensagemDaRecusa(erro), erro: true });
    } finally {
      // Também depois da recusa: as vagas podem ter mudado.
      await this.recurso.carregar();
      this.ocupado.set(false);
    }
  }
}

import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { catchError, firstValueFrom, of, throwError } from 'rxjs';
import { armazenamento } from '../../../core/armazenamento';
import { diaEmSaoPaulo } from '../../../core/datas';
import { FilaDeExecucoes } from '../../../core/offline/fila-de-execucoes';
import { criarRecurso } from '../../../core/recurso';
import { AuthStore } from '../../../core/sessao/auth.store';

/** Um exercício marcado neste aparelho hoje. */
interface Marca {
  treino: string;
  exercicio: string;
  chave: string;
  realizadoEm: string;
  cargaKg: number | null;
}

interface MarcasDoDia {
  alunoId: string;
  dia: string;
  marcas: Marca[];
  concluidos: string[];
  /** Desmarcados hoje: escondem o que a ficha guardada, atrasada, ainda diz que foi feito. */
  desmarcados?: { treino: string; exercicio: string }[];
  /** Treinos com algo desmarcado: a nota de esforço que a ficha guardada trouxer já não vale. */
  reabertos?: string[];
  /** Cargas mudadas hoje: a ficha guardada pelo service worker pode estar atrasada. */
  cargas?: Record<string, number>;
}

export interface LinhaDoTreino {
  numero: number;
  nome: string;
  /** "4 x 10" */
  series: string;
  /** "40 kg" ou "peso do corpo" */
  carga: string;
  cargaKg: number | null;
  videoUrl: string | null;
  feito: boolean;
}

const CHAVE_DAS_MARCAS = 'gymos.aluno.treino-do-dia';

const textoDaCarga = (cargaKg: number | null): string =>
  cargaKg === null ? 'peso do corpo' : `${cargaKg.toLocaleString('pt-BR')} kg`;

/** A aba escolhida sobrevive à ida e volta à evolução de um exercício. */
@Injectable({ providedIn: 'root' })
class AbaDoTreino {
  readonly nome = signal<string | null>(null);
}

/**
 * Treino do aluno. O que foi marcado fica guardado no aparelho (vale sem rede e ao reabrir) e cada
 * marca vai para a fila do T32. A ficha pode vir do service worker, atrasada: o "feito" é a união do
 * que a API disse para hoje com o que foi marcado aqui.
 */
@Injectable()
export class TreinoStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly auth = inject(AuthStore);
  private readonly fila = inject(FilaDeExecucoes);

  /** Sem ficha ativa a API responde 404: é o estado vazio da tela, não um erro. */
  readonly recurso = criarRecurso(() =>
    this.api
      .get('/api/app/treino')
      .pipe(
        catchError((erro: unknown) =>
          erro instanceof HttpErrorResponse && erro.status === 404
            ? of(null)
            : throwError(() => erro),
        ),
      ),
  );
  readonly pendentes = this.fila.pendentes;

  private readonly guardadas = signal(armazenamento.ler<MarcasDoDia>(CHAVE_DAS_MARCAS));
  private readonly escolhido = inject(AbaDoTreino).nome;

  private readonly doDia = computed<MarcasDoDia>(() => {
    const alunoId = this.auth.alunoId() ?? '';
    const dia = diaEmSaoPaulo(new Date());
    const guardadas = this.guardadas();
    return guardadas?.alunoId === alunoId && guardadas.dia === dia
      ? guardadas
      : { alunoId, dia, marcas: [], concluidos: [] };
  });

  readonly treinos = computed(() => this.recurso.dados()?.treinos ?? []);

  readonly selecionado = computed(() => {
    const ficha = this.recurso.dados();
    const nome = this.escolhido() ?? ficha?.treinoDeHoje;
    return this.treinos().find((treino) => treino.nome === nome) ?? this.treinos()[0] ?? null;
  });

  readonly ehODeHoje = computed(() => {
    const deHoje = this.recurso.dados()?.treinoDeHoje ?? this.treinos()[0]?.nome;
    return this.selecionado()?.nome === deHoje;
  });

  /** O que a API já tem de hoje (só vale se a ficha guardada for de hoje). */
  private readonly doServidor = computed(() => {
    const ficha = this.recurso.dados();
    return ficha?.hoje === this.doDia().dia ? (ficha.feitosHoje ?? []) : [];
  });

  readonly linhas = computed<LinhaDoTreino[]>(() => {
    const treino = this.selecionado();
    if (!treino) {
      return [];
    }
    const desmarcados = new Set(
      (this.doDia().desmarcados ?? [])
        .filter((item) => item.treino === treino.nome)
        .map((item) => item.exercicio),
    );
    const feitos = new Set(
      [
        ...this.doServidor().filter((feito) => !desmarcados.has(feito.exercicio)),
        ...this.doDia().marcas,
      ]
        .filter((feito) => feito.treino === treino.nome)
        .map((feito) => feito.exercicio),
    );
    const mudadas = this.doDia().cargas ?? {};
    return treino.exercicios.map((exercicio, indice) => {
      const cargaKg = mudadas[exercicio.nome] ?? exercicio.cargaKg;
      const series = `${exercicio.series} x ${exercicio.repeticoes}`;
      const carga = textoDaCarga(cargaKg);
      return {
        numero: indice + 1,
        nome: exercicio.nome,
        series,
        carga,
        cargaKg,
        videoUrl: exercicio.videoUrl,
        feito: feitos.has(exercicio.nome),
      };
    });
  });

  readonly progresso = computed(() => {
    const total = this.linhas().length;
    const feitos = this.linhas().filter((linha) => linha.feito).length;
    return { feitos, total, percentual: total ? Math.round((feitos / total) * 100) : 0 };
  });

  readonly proximo = computed(() => this.linhas().find((linha) => !linha.feito) ?? null);

  readonly concluido = computed(() => {
    const nome = this.selecionado()?.nome ?? '';
    const doDia = this.doDia();
    return (
      doDia.concluidos.includes(nome) ||
      (!doDia.reabertos?.includes(nome) &&
        this.doServidor().some((feito) => feito.treino === nome && feito.esforco !== null))
    );
  });

  constructor() {
    // Depois que a fila esvazia, a próxima leitura da ficha já traz o que foi enviado.
    let anteriores = 0;
    effect(() => {
      const pendentes = this.fila.pendentes();
      if (anteriores > 0 && pendentes === 0) {
        untracked(() => void this.recurso.carregar());
      }
      anteriores = pendentes;
    });
  }

  escolher(nome: string): void {
    this.escolhido.set(nome);
  }

  async marcar(nome: string): Promise<void> {
    const treino = this.selecionado();
    const linha = this.linhas().find((item) => item.nome === nome);
    if (!treino || !linha || linha.feito) {
      return;
    }
    // Mantém a aba mesmo que a API passe a apontar outro treino.
    this.escolhido.set(treino.nome);
    const marca: Marca = {
      treino: treino.nome,
      exercicio: nome,
      chave: crypto.randomUUID(),
      realizadoEm: new Date().toISOString(),
      cargaKg: linha.cargaKg,
    };
    const doDia = this.doDia();
    this.guardar({
      ...doDia,
      marcas: [...doDia.marcas, marca],
      desmarcados: doDia.desmarcados?.filter(
        (item) => item.treino !== treino.nome || item.exercicio !== nome,
      ),
    });
    await this.fila.registrar({ ...marca, esforco: null });
  }

  /** Desmarca: o treino do dia deixa de estar concluído. A carga mudada continua. */
  async desmarcar(nome: string): Promise<void> {
    const treino = this.selecionado();
    const linha = this.linhas().find((item) => item.nome === nome);
    if (!treino || !linha?.feito) {
      return;
    }
    this.escolhido.set(treino.nome);
    const outro = (item: { treino: string; exercicio: string }) =>
      item.treino !== treino.nome || item.exercicio !== nome;
    const doDia = this.doDia();
    this.guardar({
      ...doDia,
      marcas: doDia.marcas.filter(outro),
      desmarcados: [
        ...(doDia.desmarcados ?? []).filter(outro),
        { treino: treino.nome, exercicio: nome },
      ],
      concluidos: doDia.concluidos.filter((item) => item !== treino.nome),
      reabertos: [...new Set([...(doDia.reabertos ?? []), treino.nome])],
    });
    await this.fila.desmarcar({ treino: treino.nome, exercicio: nome });
  }

  /** Finalizar treino: marca de uma vez o que falta. */
  async marcarRestantes(): Promise<void> {
    await Promise.all(
      this.linhas()
        .filter((linha) => !linha.feito)
        .map((linha) => this.marcar(linha.nome)),
    );
  }

  /** Muda a carga no servidor (precisa de rede) e já a mostra aqui. */
  async mudarCarga(nome: string, cargaKg: number): Promise<void> {
    await firstValueFrom(
      this.api.put('/api/app/treino/cargas', {
        exercicio: nome,
        cargaKg,
        realizadoEm: new Date().toISOString(),
      }),
    );
    const doDia = this.doDia();
    this.guardar({ ...doDia, cargas: { ...doDia.cargas, [nome]: cargaKg } });
    // Atualiza também a ficha guardada para uso sem rede.
    void this.recurso.carregar();
  }

  /** Concluir: a nota de esforço completa os exercícios marcados (mesma chave, sem duplicar). */
  async concluir(esforco: number): Promise<void> {
    const treino = this.selecionado();
    if (!treino) {
      return;
    }
    const doDia = this.doDia();
    this.guardar({ ...doDia, concluidos: [...doDia.concluidos, treino.nome] });
    // Todas entram na fila já: uma desmarcação feita durante o envio fica depois delas.
    await Promise.all(
      doDia.marcas
        .filter((item) => item.treino === treino.nome)
        .map((marca) => this.fila.registrar({ ...marca, esforco })),
    );
  }

  private guardar(marcas: MarcasDoDia): void {
    this.guardadas.set(marcas);
    armazenamento.gravar(CHAVE_DAS_MARCAS, marcas);
  }
}

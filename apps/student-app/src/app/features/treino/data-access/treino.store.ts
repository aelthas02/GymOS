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
  pesoDoCorpo?: boolean;
  /** O exercício da ficha que este alternativo substitui hoje. */
  noLugarDe?: string;
}

/** A carga escolhida hoje: em kg ou peso do corpo (com o adicional em `cargaKg`). */
export interface Carga {
  cargaKg: number | null;
  pesoDoCorpo: boolean;
}

export type Alternativa = Schemas['AlternativaDoAlunoDto'];

interface MarcasDoDia {
  alunoId: string;
  dia: string;
  marcas: Marca[];
  concluidos: string[];
  /** Desmarcados hoje: escondem o que a ficha guardada, atrasada, ainda diz que foi feito. */
  desmarcados?: { treino: string; exercicio: string }[];
  /** Treinos com algo desmarcado: a nota de esforço que a ficha guardada trouxer já não vale. */
  reabertos?: string[];
  /** Cargas mudadas hoje (versão antiga, só kg). */
  cargas?: Record<string, number>;
  /** Cargas mudadas hoje: a ficha guardada pelo service worker pode estar atrasada. */
  cargasDoDia?: Record<string, Carga>;
  /** Trocas de hoje ("A|Supino reto" → "Supino com halteres"); amanhã volta o original. */
  trocas?: Record<string, string>;
  /** Trocas desfeitas hoje: escondem a que a API ainda mostra pela marca já enviada. */
  destrocados?: string[];
}

export interface LinhaDoTreino {
  numero: number;
  /** O que o aluno faz hoje: o da ficha ou o alternativo escolhido. */
  nome: string;
  /** O exercício da ficha. */
  original: string;
  /** O da ficha, quando hoje é um alternativo no lugar dele. */
  noLugarDe: string | null;
  /** "4 x 10" */
  series: string;
  /** "40 kg", "Peso do corpo" ou "PC + 10 kg" */
  carga: string;
  cargaKg: number | null;
  pesoDoCorpo: boolean;
  videoUrl: string | null;
  feito: boolean;
  alternativas: readonly Alternativa[];
}

const CHAVE_DAS_MARCAS = 'gymos.aluno.treino-do-dia';

/** "40 kg", "Peso do corpo", "PC + 10 kg" ou "Sem carga" (alternativo ainda não feito). */
export function textoDaCarga({ cargaKg, pesoDoCorpo }: Carga): string {
  if (pesoDoCorpo) {
    return cargaKg ? `PC + ${cargaKg.toLocaleString('pt-BR')} kg` : 'Peso do corpo';
  }
  return cargaKg === null ? 'Sem carga' : `${cargaKg.toLocaleString('pt-BR')} kg`;
}

const chaveDaTroca = (treino: string, original: string): string => `${treino}|${original}`;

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
    const trocas = this.trocasDe(treino.nome, desmarcados);
    return treino.exercicios.map((exercicio, indice) => {
      // A ficha guardada pelo service worker pode ser de antes das alternativas.
      const alternativas: readonly Alternativa[] | undefined = exercicio.alternativas;
      const trocado = trocas.get(exercicio.nome) ?? null;
      const alternativa = trocado
        ? (alternativas?.find((item) => item.nome === trocado) ?? {
            cargaKg: null,
            pesoDoCorpo: false,
            videoUrl: null,
          })
        : null;
      const nome = trocado ?? exercicio.nome;
      const prescrita: Carga = alternativa ?? {
        cargaKg: exercicio.cargaKg,
        pesoDoCorpo: exercicio.pesoDoCorpo,
      };
      const carga = this.cargaDeHoje(nome) ?? prescrita;
      return {
        numero: indice + 1,
        nome,
        original: exercicio.nome,
        noLugarDe: trocado ? exercicio.nome : null,
        series: `${exercicio.series} x ${exercicio.repeticoes}`,
        carga: textoDaCarga(carga),
        cargaKg: carga.cargaKg,
        pesoDoCorpo: carga.pesoDoCorpo,
        videoUrl: alternativa ? alternativa.videoUrl : exercicio.videoUrl,
        feito: feitos.has(nome),
        alternativas: alternativas ?? [],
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

  /** "Trocar" só no treino de hoje: a linha passa a ser o alternativo, no lugar do original. */
  trocar(original: string, alternativo: string): void {
    const treino = this.selecionado();
    const linha = this.linhas().find((item) => item.original === original);
    if (!treino || !linha || linha.feito) {
      return;
    }
    this.escolhido.set(treino.nome);
    const chave = chaveDaTroca(treino.nome, original);
    const doDia = this.doDia();
    this.guardar({
      ...doDia,
      trocas: { ...doDia.trocas, [chave]: alternativo },
      destrocados: doDia.destrocados?.filter((item) => item !== chave),
    });
  }

  /** "Voltar ao original": desfaz a troca de hoje (só antes de marcar o exercício como feito). */
  voltarAoOriginal(original: string): void {
    const treino = this.selecionado();
    const linha = this.linhas().find((item) => item.original === original);
    if (!treino || !linha || linha.feito) {
      return;
    }
    const chave = chaveDaTroca(treino.nome, original);
    const doDia = this.doDia();
    const trocas = { ...doDia.trocas };
    delete trocas[chave];
    this.guardar({
      ...doDia,
      trocas,
      destrocados: [...new Set([...(doDia.destrocados ?? []), chave])],
    });
  }

  /** As trocas de hoje no treino: as feitas aqui e as que a API já tem pelas marcas enviadas. */
  private trocasDe(treino: string, desmarcados: ReadonlySet<string>): Map<string, string> {
    const doDia = this.doDia();
    const trocas = new Map<string, string>();
    for (const feito of this.doServidor()) {
      const chave = feito.noLugarDe ? chaveDaTroca(treino, feito.noLugarDe) : null;
      if (
        feito.treino === treino &&
        feito.noLugarDe &&
        chave &&
        !desmarcados.has(feito.exercicio) &&
        !doDia.destrocados?.includes(chave)
      ) {
        trocas.set(feito.noLugarDe, feito.exercicio);
      }
    }
    for (const [chave, alternativo] of Object.entries(doDia.trocas ?? {})) {
      const [deTreino, original] = chave.split('|');
      if (deTreino === treino && original) {
        trocas.set(original, alternativo);
      }
    }
    return trocas;
  }

  /** A carga mudada hoje neste aparelho, se houver. */
  private cargaDeHoje(nome: string): Carga | null {
    const doDia = this.doDia();
    const nova = doDia.cargasDoDia?.[nome];
    const antiga = doDia.cargas?.[nome];
    if (nova) {
      return nova;
    }
    return antiga === undefined ? null : { cargaKg: antiga, pesoDoCorpo: false };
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
      ...(linha.pesoDoCorpo ? { pesoDoCorpo: true } : {}),
      ...(linha.noLugarDe ? { noLugarDe: linha.noLugarDe } : {}),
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

  /**
   * Muda a carga no servidor (precisa de rede) e já a mostra aqui. No peso do corpo, `cargaKg` é o
   * adicional. Num alternativo, a carga é dele (`noLugarDe` diz qual da ficha ele substitui).
   */
  async mudarCarga(linha: LinhaDoTreino, cargaKg: number, pesoDoCorpo: boolean): Promise<void> {
    await firstValueFrom(
      this.api.put('/api/app/treino/cargas', {
        exercicio: linha.nome,
        cargaKg,
        ...(pesoDoCorpo ? { pesoDoCorpo } : {}),
        ...(linha.noLugarDe ? { noLugarDe: linha.noLugarDe } : {}),
        realizadoEm: new Date().toISOString(),
      }),
    );
    const doDia = this.doDia();
    this.guardar({
      ...doDia,
      cargasDoDia: { ...doDia.cargasDoDia, [linha.nome]: { cargaKg, pesoDoCorpo } },
    });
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

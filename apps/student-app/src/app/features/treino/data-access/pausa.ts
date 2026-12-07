import { Injectable, signal } from '@angular/core';

const DURACAO_EM_MS = 60_000;
const BIPE_EM_SEGUNDOS = 1;

/**
 * Pausa de 1 minuto entre séries, uma de cada vez. Mora no app (e não na tela) para continuar
 * contando, e tocar o bipe, se o aluno sair do Treino.
 */
@Injectable({ providedIn: 'root' })
export class Pausa {
  private readonly emCurso = signal<{ exercicio: string; restante: number } | null>(null);
  private readonly terminada = signal<string | null>(null);
  private relogio: ReturnType<typeof setInterval> | undefined;
  private som: AudioContext | undefined;

  /** O exercício em pausa e os segundos que faltam. */
  readonly atual = this.emCurso.asReadonly();
  /** O exercício cuja pausa acabou de terminar, para o aviso na tela. */
  readonly encerrada = this.terminada.asReadonly();

  iniciar(exercicio: string): void {
    this.cancelar();
    this.prepararSom();
    // O fim é um instante: o contador não atrasa com a aba em segundo plano.
    const fim = Date.now() + DURACAO_EM_MS;
    this.emCurso.set({ exercicio, restante: DURACAO_EM_MS / 1000 });
    this.relogio = setInterval(() => {
      const restante = Math.max(0, Math.ceil((fim - Date.now()) / 1000));
      if (restante > 0) {
        this.emCurso.set({ exercicio, restante });
        return;
      }
      this.cancelar();
      this.terminada.set(exercicio);
      this.bipar();
    }, 250);
  }

  cancelar(): void {
    clearInterval(this.relogio);
    this.emCurso.set(null);
    this.terminada.set(null);
  }

  /** O navegador só libera o som a partir de um toque: o contexto nasce no início da pausa. */
  private prepararSom(): void {
    try {
      this.som ??= new AudioContext();
      void this.som.resume();
    } catch {
      // Sem Web Audio, a pausa segue só com o aviso na tela.
    }
  }

  private bipar(): void {
    const som = this.som;
    if (!som) {
      return;
    }
    const tom = som.createOscillator();
    const volume = som.createGain();
    const fim = som.currentTime + BIPE_EM_SEGUNDOS;
    tom.frequency.value = 880;
    volume.gain.setValueAtTime(0.4, som.currentTime);
    // A descida no fim evita o estalo do corte seco.
    volume.gain.setValueAtTime(0.4, fim - 0.1);
    volume.gain.linearRampToValueAtTime(0, fim);
    tom.connect(volume).connect(som.destination);
    tom.start();
    tom.stop(fim);
  }
}

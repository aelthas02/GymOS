import type { Relogio } from '../application/portas';

/** O relógio do computador somado à diferença medida em relação ao servidor. */
export class RelogioCorrigido implements Relogio {
  constructor(
    private readonly desvioEmMs: () => number,
    private readonly sistema: () => Date = () => new Date(),
  ) {}

  agora(): Date {
    return new Date(this.sistema().getTime() + this.desvioEmMs());
  }

  local(): Date {
    return this.sistema();
  }
}

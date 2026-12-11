import { computed, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { accentPalette, accentTextOnDark, type AccentPalette } from '../../../styles/contrast';
import { tokens } from '../../../styles/tokens';

/** `system` segue o sistema operacional; `light` e `dark` são a escolha da pessoa. */
export type ThemeMode = 'system' | 'light' | 'dark';

const CHAVE_DO_MODO = 'gymos.tema';
const CONSULTA_ESCURA = '(prefers-color-scheme: dark)';
const MODOS: readonly ThemeMode[] = ['system', 'light', 'dark'];

/**
 * Tema da academia (ADR-014). Recebe a cor de destaque e escreve no `documentElement` as três
 * variáveis derivadas dela; o restante do CSS só lê `var(--accent*)`. Quem carrega a cor da API
 * (T14 no painel, T32 no app do aluno) chama `setAccent`.
 *
 * O modo escuro só existe para quem chama `initMode` (o painel): ele grava `data-tema="escuro"` no
 * `<html>`, e `tema-escuro.css` redefine os tokens.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly documento = inject(DOCUMENT);
  private readonly root = this.documento.documentElement;
  private readonly current = signal<AccentPalette>(accentPalette(tokens.accent));
  private readonly escolhido = signal<ThemeMode>('light');
  private readonly sistemaEscuro = signal(false);

  readonly palette = this.current.asReadonly();
  readonly accent = computed(() => this.current().accent);
  readonly accentContrast = computed(() => this.current().contrast);
  readonly accentText = computed(() => this.current().text);

  /** O modo escolhido (`system` inclusive). */
  readonly mode = this.escolhido.asReadonly();
  /** O modo escuro está valendo agora. */
  readonly dark = computed(
    () => this.escolhido() === 'dark' || (this.escolhido() === 'system' && this.sistemaEscuro()),
  );

  /** Lança `InvalidHexColorError` se a cor não for `#RGB` ou `#RRGGBB`; o tema fica como estava. */
  setAccent(hex: string): void {
    const palette = accentPalette(hex);

    this.root.style.setProperty('--accent', palette.accent);
    this.root.style.setProperty('--accent-contrast', palette.contrast);
    this.root.style.setProperty('--accent-text', palette.text);
    this.root.style.setProperty('--accent-text-escuro', accentTextOnDark(hex));
    this.current.set(palette);
  }

  /** Liga o modo escuro: lê a escolha salva (padrão: o sistema) e acompanha o sistema. */
  initMode(): void {
    const consulta = this.documento.defaultView?.matchMedia?.(CONSULTA_ESCURA);
    if (consulta) {
      this.sistemaEscuro.set(consulta.matches);
      consulta.addEventListener('change', (evento) => {
        this.sistemaEscuro.set(evento.matches);
        this.aplicar();
      });
    }
    const salvo = this.lerModo();
    this.escolhido.set(salvo ?? 'system');
    this.aplicar();
  }

  setMode(mode: ThemeMode): void {
    this.escolhido.set(mode);
    this.gravarModo(mode);
    this.aplicar();
  }

  /** Alterna entre claro e escuro a partir do que está valendo agora. */
  toggleDark(): void {
    this.setMode(this.dark() ? 'light' : 'dark');
  }

  private aplicar(): void {
    if (this.dark()) {
      this.root.setAttribute('data-tema', 'escuro');
    } else {
      this.root.removeAttribute('data-tema');
    }
  }

  private lerModo(): ThemeMode | null {
    try {
      const valor = this.documento.defaultView?.localStorage.getItem(CHAVE_DO_MODO);
      return MODOS.find((modo) => modo === valor) ?? null;
    } catch {
      return null;
    }
  }

  private gravarModo(mode: ThemeMode): void {
    try {
      this.documento.defaultView?.localStorage.setItem(CHAVE_DO_MODO, mode);
    } catch {
      // Sem armazenamento: vale só nesta aba.
    }
  }
}

import { Location } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

/**
 * As telas abertas dentro do app logado, para o botão "Voltar" saber se há para onde voltar sem sair
 * do app (link direto, notificação ou entrada).
 */
@Injectable({ providedIn: 'root' })
export class Historico {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private pilha: string[] = [];

  constructor() {
    let peloNavegador = false;
    this.router.events.pipe(takeUntilDestroyed()).subscribe((evento) => {
      if (evento instanceof NavigationStart) {
        peloNavegador = evento.navigationTrigger === 'popstate';
      } else if (evento instanceof NavigationEnd) {
        this.anotar(evento.urlAfterRedirects, peloNavegador);
      }
    });
  }

  /** O shell recomeça a contagem: o que veio antes da entrada não é destino. */
  recomecar(): void {
    this.pilha = [];
  }

  /** Volta à tela anterior; sem ela, vai à aba de origem. */
  voltar(origem: string): void {
    if (this.pilha.length > 1) {
      this.location.back();
    } else {
      void this.router.navigateByUrl(origem, { replaceUrl: true });
    }
  }

  private anotar(url: string, peloNavegador: boolean): void {
    if (peloNavegador && this.pilha.at(-2) === url) {
      this.pilha.pop();
    } else if (this.router.currentNavigation()?.extras.replaceUrl) {
      this.pilha.splice(-1, 1, url);
    } else if (this.pilha.at(-1) !== url) {
      this.pilha.push(url);
    }
  }
}

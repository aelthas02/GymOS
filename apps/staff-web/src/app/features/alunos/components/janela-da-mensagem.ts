import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { KeyboardSafe } from '@gymos/shared-forms';
import { Button, Modal, ToastService } from '@gymos/ui';
import { firstValueFrom } from 'rxjs';
import { mensagemDaApi } from '../utils/apresentacao';
import { ESTILOS_DAS_JANELAS_DO_ACOMPANHAMENTO } from './estilos-do-acompanhamento';

/** O mesmo limite do texto de um aviso no app. */
const TAMANHO_DA_MENSAGEM = 500;

/** "Falar com o aluno": a mensagem chega como aviso no app (e push, se o aluno ativou). */
@Component({
  selector: 'app-janela-da-mensagem',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Button, Modal],
  styles: [ESTILOS_DAS_JANELAS_DO_ACOMPANHAMENTO],
  template: `
    <ui-modal
      [heading]="'Falar com ' + primeiroNome()"
      [open]="aluno() !== null"
      (openChange)="aoMudar($event)"
    >
      <form class="campos" novalidate appKeyboardSafe (submit)="enviar($event)">
        <div class="rotulado">
          <label for="mensagem-texto">Mensagem</label>
          <textarea
            id="mensagem-texto"
            class="campo campo--texto"
            rows="4"
            [attr.maxlength]="tamanho"
            aria-describedby="mensagem-nota"
            [value]="texto()"
            (input)="texto.set(valor($event))"
          ></textarea>
          <p class="nota" id="mensagem-nota">
            Chega no app do aluno como aviso, com notificação se ele ativou.
            {{ texto().length }}/{{ tamanho }}
          </p>
        </div>
        @if (erro()) {
          <p class="erro" role="alert">{{ erro() }}</p>
        }
      </form>
      <ui-button footer variant="outline" (click)="fechar.emit()">Cancelar</ui-button>
      <ui-button
        footer
        variant="accent"
        [loading]="enviando()"
        [disabled]="!texto().trim()"
        (click)="enviar()"
      >
        Enviar mensagem
      </ui-button>
    </ui-modal>
  `,
})
export class JanelaDaMensagem {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly toast = inject(ToastService);

  /** Aberta enquanto há um aluno. */
  readonly aluno = input<{ id: string; nome: string } | null>(null);
  readonly fechar = output<void>();

  protected readonly tamanho = TAMANHO_DA_MENSAGEM;
  protected readonly texto = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly enviando = signal(false);

  constructor() {
    // Cada aluno começa com a janela limpa.
    effect(() => {
      this.aluno();
      this.texto.set('');
      this.erro.set(null);
    });
  }

  protected primeiroNome(): string {
    return this.aluno()?.nome.split(' ')[0] ?? 'o aluno';
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLTextAreaElement).value;
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }

  protected async enviar(evento?: Event): Promise<void> {
    evento?.preventDefault();
    const aluno = this.aluno();
    const texto = this.texto().trim();
    if (!aluno || !texto || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.erro.set(null);
    try {
      await firstValueFrom(
        this.api.post(
          '/api/acompanhamento/alunos/{alunoId}/mensagem',
          { texto },
          { caminho: { alunoId: aluno.id } },
        ),
      );
      this.toast.show({ message: `Mensagem enviada a ${aluno.nome}.`, tone: 'success' });
      this.fechar.emit();
    } catch (falha) {
      this.erro.set(mensagemDaApi(falha, 'Não foi possível enviar a mensagem.'));
    } finally {
      this.enviando.set(false);
    }
  }
}

import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { Button, Field, FieldControl, ToastService } from '@gymos/ui';
import { finalize } from 'rxjs';
import { AcoesDeAcesso } from '../data-access/acoes-de-acesso';
import type { AlunoDaBusca } from '../models/acesso';
import { mensagemDaApi } from '../utils/apresentacao';
import { BuscaDeAluno } from './busca-de-aluno';

/** Conteúdo da janela "Liberar acesso manual": aluno e motivo, os dois obrigatórios. */
@Component({
  selector: 'app-formulario-de-liberacao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Field, FieldControl, BuscaDeAluno],
  styles: `
    form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    textarea {
      box-sizing: border-box;
      width: 100%;
      padding: 10px 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
      resize: vertical;
    }
    textarea:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .falha {
      margin: 0;
      color: var(--badge-late-fg);
      font-size: 13px;
    }
    .acoes {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
  template: `
    <form novalidate (submit)="enviar($event)">
      <app-busca-de-aluno [(aluno)]="aluno" [erro]="erroDoAluno()" />
      <ui-field
        label="Motivo"
        hint="Fica registrado no log de atividades."
        [error]="erroDoMotivo()"
      >
        <textarea
          uiFieldControl
          rows="3"
          maxlength="200"
          [value]="motivo()"
          (input)="escrever($event)"
        ></textarea>
      </ui-field>
      @if (falha()) {
        <p class="falha" role="alert">{{ falha() }}</p>
      }
      <div class="acoes">
        <ui-button variant="outline" (click)="concluido.emit()">Cancelar</ui-button>
        <ui-button type="submit" variant="accent" [loading]="enviando()">Liberar entrada</ui-button>
      </div>
    </form>
  `,
})
export class FormularioDeLiberacao {
  private readonly acoes = inject(AcoesDeAcesso);
  private readonly toast = inject(ToastService);

  readonly concluido = output<void>();

  protected readonly aluno = signal<AlunoDaBusca | null>(null);
  protected readonly motivo = signal('');
  protected readonly erroDoAluno = signal<string | undefined>(undefined);
  protected readonly erroDoMotivo = signal<string | undefined>(undefined);
  protected readonly falha = signal('');
  protected readonly enviando = signal(false);

  protected escrever(evento: Event): void {
    this.motivo.set((evento.target as HTMLTextAreaElement).value);
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    const aluno = this.aluno();
    const motivo = this.motivo().trim();
    this.erroDoAluno.set(aluno ? undefined : 'Escolha o aluno na lista.');
    this.erroDoMotivo.set(motivo ? undefined : 'Informe o motivo.');
    if (!aluno || !motivo || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set('');
    this.acoes
      .liberarManualmente(aluno.id, motivo)
      .pipe(finalize(() => this.enviando.set(false)))
      .subscribe({
        next: () => {
          this.toast.show({ message: `Entrada de ${aluno.nome} liberada.`, tone: 'success' });
          this.concluido.emit();
        },
        error: (erro: unknown) =>
          this.falha.set(mensagemDaApi(erro, 'Não foi possível liberar o acesso.')),
      });
  }
}

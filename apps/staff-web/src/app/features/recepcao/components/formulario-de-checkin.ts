import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { Button, ToastService } from '@gymos/ui';
import { finalize } from 'rxjs';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { BuscaDeAluno } from '../../acesso/components/busca-de-aluno';
import type { AlunoDaBusca } from '../../acesso/models/acesso';
import { ESTILOS_DO_FORMULARIO } from './estilos-do-formulario';

/**
 * "Registrar check-in": escolhe o aluno e registra a entrada pelo caso de uso do T23a. As regras de
 * acesso valem como na catraca; negado fica na janela, com o motivo.
 */
@Component({
  selector: 'app-formulario-de-checkin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, BuscaDeAluno],
  styles: ESTILOS_DO_FORMULARIO,
  template: `
    <form novalidate (submit)="enviar($event)">
      <app-busca-de-aluno [aluno]="aluno()" (alunoChange)="escolher($event)" [erro]="erro()" />
      @if (falha()) {
        <p class="falha" role="alert">{{ falha() }}</p>
      }
      <div class="acoes">
        <ui-button variant="outline" (click)="concluido.emit()">Fechar</ui-button>
        <ui-button type="submit" variant="accent" [loading]="enviando()">
          Registrar entrada
        </ui-button>
      </div>
    </form>
  `,
})
export class FormularioDeCheckin {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly toast = inject(ToastService);

  readonly registrado = output<void>();
  readonly concluido = output<void>();

  protected readonly aluno = signal<AlunoDaBusca | null>(null);
  protected readonly erro = signal<string | undefined>(undefined);
  protected readonly falha = signal('');
  protected readonly enviando = signal(false);

  protected escolher(aluno: AlunoDaBusca | null): void {
    this.aluno.set(aluno);
    this.erro.set(undefined);
    this.falha.set('');
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    const aluno = this.aluno();
    this.erro.set(aluno ? undefined : 'Escolha o aluno na lista.');
    if (!aluno || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set('');
    this.api
      .post('/api/acesso/check-in', { alunoId: aluno.id, direcao: 'entrada' })
      .pipe(finalize(() => this.enviando.set(false)))
      .subscribe({
        next: ({ acesso }) => {
          this.registrado.emit();
          if (acesso.resultado === 'negado') {
            this.falha.set(`Entrada negada: ${acesso.motivoTexto ?? 'regra de acesso'}.`);
            return;
          }
          this.toast.show({ message: `Entrada de ${aluno.nome} liberada.`, tone: 'success' });
          this.concluido.emit();
        },
        error: (erro: unknown) =>
          this.falha.set(mensagemDaApi(erro, 'Não foi possível registrar o check-in.')),
      });
  }
}

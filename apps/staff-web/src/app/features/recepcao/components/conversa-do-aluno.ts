import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import { Badge, Button, ChatThread, type ChatQuickAction, ToastService } from '@gymos/ui';
import { finalize, type Observable } from 'rxjs';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { FalarStore } from '../data-access/falar.store';
import type { DetalheDaConversa } from '../models/recepcao';
import { linhaDoAluno, mensagensDaConversa, seloDaConversa } from '../utils/apresentacao';

type IdDaAcao = 'link' | 'segunda-via' | 'nova-data' | 'lembrete';

/** As ações rápidas e a permissão que a API exige para cada uma. */
const ACOES: readonly (ChatQuickAction & {
  id: IdDaAcao;
  permissao: 'financeiro:criar' | 'alunos:editar';
})[] = [
  { id: 'link', label: 'Enviar link de pagamento', permissao: 'financeiro:criar' },
  { id: 'segunda-via', label: 'Segunda via do boleto', permissao: 'financeiro:criar' },
  { id: 'nova-data', label: 'Combinar nova data', permissao: 'alunos:editar' },
  { id: 'lembrete', label: 'Lembrar vencimento', permissao: 'financeiro:criar' },
];

/** A coluna "Conversa": cabeçalho, mensagens, ações rápidas e o campo de escrita. */
@Component({
  selector: 'app-conversa-do-aluno',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge, Button, ChatThread],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 14px 18px;
      border-bottom: 1px solid var(--divider);
    }
    header b {
      font-size: 16px;
    }
    header div div {
      color: var(--muted);
      font-size: 13px;
    }
    form {
      display: flex;
      gap: 10px;
      padding: 12px 18px;
      border-top: 1px solid var(--divider);
    }
    input {
      flex: 1;
      min-width: 0;
      height: 44px;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
    }
    input:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    form ::ng-deep ui-button button {
      min-height: 44px;
      border: 0;
    }
  `,
  template: `
    <header>
      <div>
        <b>{{ conversa().aluno.nome }}</b>
        <div>{{ linha() }}</div>
      </div>
      <ui-badge [variant]="selo().tom">{{ selo().texto }}</ui-badge>
    </header>
    <ui-chat-thread
      [label]="'Conversa com ' + conversa().aluno.nome"
      [messages]="mensagens()"
      [quickActions]="acoes()"
      (quickAction)="executar($event)"
    />
    @if (podeEscrever) {
      <form novalidate (submit)="enviar($event)">
        <input
          type="text"
          aria-label="Escreva uma mensagem"
          placeholder="Escreva uma mensagem"
          maxlength="1000"
          autocomplete="off"
          enterkeyhint="send"
          [value]="texto()"
          (input)="escrever($event)"
        />
        <ui-button type="submit" variant="accent" [loading]="enviando()">Enviar</ui-button>
      </form>
    }
  `,
})
export class ConversaDoAluno {
  private readonly store = inject(FalarStore);
  private readonly toast = inject(ToastService);
  private readonly permissoes = inject(PERMISSION_CHECKER);

  readonly conversa = input.required<DetalheDaConversa>();
  readonly combinarNovaData = output<void>();

  protected readonly podeEscrever = this.permissoes.pode('recepcao:criar');
  protected readonly texto = signal('');
  protected readonly enviando = signal(false);
  private emAndamento = false;

  protected readonly linha = computed(() => linhaDoAluno(this.conversa().aluno));
  protected readonly selo = computed(() => seloDaConversa(this.conversa()));
  protected readonly mensagens = computed(() => mensagensDaConversa(this.conversa(), new Date()));

  /** Sem parcela a receber não há o que cobrar: as ações somem. */
  protected readonly acoes = computed(() =>
    this.conversa().parcela ? ACOES.filter((acao) => this.permissoes.pode(acao.permissao)) : [],
  );

  protected escrever(evento: Event): void {
    this.texto.set((evento.target as HTMLInputElement).value);
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    const texto = this.texto().trim();
    if (!texto || this.enviando()) {
      return;
    }
    const alunoId = this.conversa().aluno.id;
    this.enviando.set(true);
    this.store
      .enviarMensagem(alunoId, texto)
      .pipe(finalize(() => this.enviando.set(false)))
      .subscribe({
        next: ({ enviada, motivo }) => {
          if (enviada) {
            this.texto.set('');
          } else {
            this.toast.show({
              message: `A mensagem não saiu: ${motivo ?? ''}`.trim(),
              tone: 'error',
            });
          }
        },
        error: (falha: unknown) => this.avisar(falha, 'Não foi possível enviar a mensagem.'),
      });
  }

  protected executar({ id }: ChatQuickAction): void {
    const parcela = this.conversa().parcela;
    if (!parcela || this.emAndamento) {
      return;
    }
    switch (id as IdDaAcao) {
      case 'nova-data':
        this.combinarNovaData.emit();
        break;
      case 'link':
        this.cobrar(this.store.enviarLink(parcela.id), 'Link de pagamento enviado.');
        break;
      case 'segunda-via':
        this.cobrar(this.store.segundaViaDoBoleto(parcela.id), 'Segunda via enviada.');
        break;
      case 'lembrete':
        this.cobrar(this.store.lembrarVencimento(parcela.id), 'Lembrete enviado.');
        break;
    }
  }

  /** Um clique repetido não manda a cobrança duas vezes. */
  private cobrar(acao: Observable<{ naoEnviada?: string }>, sucesso: string): void {
    this.emAndamento = true;
    acao.pipe(finalize(() => (this.emAndamento = false))).subscribe({
      next: ({ naoEnviada }) =>
        this.toast.show(
          naoEnviada
            ? {
                message: `A cobrança foi criada, mas a mensagem não saiu: ${naoEnviada}`,
                tone: 'error',
              }
            : { message: sucesso, tone: 'success' },
        ),
      error: (falha: unknown) => this.avisar(falha, 'Não foi possível concluir a cobrança.'),
    });
  }

  private avisar(falha: unknown, padrao: string): void {
    this.toast.show({ message: mensagemDaApi(falha, padrao), tone: 'error' });
  }
}

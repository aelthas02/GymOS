import { computed, inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { centavos, formatarBrl } from '@gymos/shared-money';
import { firstValueFrom, forkJoin } from 'rxjs';
import { diaCompleto, diaEMes, nomeDoMes, diaEmSaoPaulo } from '../../../core/datas';
import { mensagemDaRecusa, mensagemDoErro } from '../../../core/mensagem-da-api';
import { criarRecurso } from '../../../core/recurso';

const PAGAMENTOS_NA_TELA = 6;

const FORMAS: Record<string, string> = {
  pix: 'PIX',
  cartao: 'Cartão',
  boleto: 'Boleto',
  dinheiro: 'Dinheiro',
  link: 'Link de pagamento',
  debito: 'Débito',
};

export const reais = (valor: number): string => formatarBrl(centavos(valor));

/** "Plano Mensal" vira "Plano mensal"; um nome que já começa com "Plano" não repete. */
export const nomeDoPlano = (nome: string): string =>
  /^plano\b/i.test(nome) ? nome : `Plano ${nome.toLocaleLowerCase('pt-BR')}`;

/** "Musculação e aulas coletivas". */
function modalidadesEmTexto(modalidades: readonly string[]): string {
  const nomes = modalidades.map((nome, i) => (i === 0 ? nome : nome.toLocaleLowerCase('pt-BR')));
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : (nomes[0] ?? '');
}

@Injectable()
export class PlanoStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly recurso = criarRecurso(() =>
    forkJoin({
      contrato: this.api.get('/api/app/contrato'),
      parcelas: this.api.get('/api/app/cobranca/parcelas'),
      pagamentos: this.api.get('/api/app/cobranca/pagamentos'),
      forma: this.api.get('/api/app/cobranca/forma-de-pagamento'),
    }),
  );

  readonly ocupado = signal(false);
  readonly recado = signal<{ texto: string; erro: boolean } | null>(null);
  readonly cobranca = signal<Schemas['CobrancaDto'] | null>(null);

  readonly plano = computed(() => {
    const dados = this.recurso.dados()?.contrato;
    const contrato = dados?.contrato;
    if (!dados?.plano || !contrato) {
      return null;
    }
    const estado = dados.avaliacao?.estado ?? contrato.estado;
    return {
      rotulo: nomeDoPlano(dados.plano.nome),
      titulo:
        estado === 'trancado'
          ? 'Plano trancado'
          : estado === 'encerrado'
            ? 'Plano encerrado'
            : `Vence em ${diaEMes(contrato.fim)}`,
      resumo: [
        modalidadesEmTexto(dados.plano.modalidades),
        reais(dados.plano.valorDaParcelaCentavos),
      ]
        .filter(Boolean)
        .join(', '),
      // Só perto do fim: um segundo toque depois de renovar não soma outro período.
      podeRenovar: dados.avisarRenovacao,
      podeTrancar: dados.podeTrancar,
      maximoDeDias: dados.trancamentoMaximoDias,
    };
  });

  private readonly formaAtual = computed(() => this.recurso.dados()?.forma.atual ?? null);

  readonly forma = computed(() => {
    const forma = this.formaAtual();
    if (!forma) {
      return 'Nenhuma escolhida';
    }
    return forma.finalDoCartao
      ? `Cartão final ${forma.finalDoCartao}`
      : (FORMAS[forma.forma] ?? forma.forma);
  });

  readonly pagamentos = computed(() => {
    const final = this.formaAtual()?.finalDoCartao;
    return [...(this.recurso.dados()?.pagamentos ?? [])]
      .sort((a, b) => b.confirmadoEm.localeCompare(a.confirmadoEm))
      .slice(0, PAGAMENTOS_NA_TELA)
      .map((pagamento) => ({
        id: pagamento.id,
        mes: nomeDoMes(diaEmSaoPaulo(new Date(pagamento.confirmadoEm))),
        forma:
          pagamento.forma === 'cartao' && final
            ? `Cartão final ${final}`
            : (FORMAS[pagamento.forma] ?? pagamento.forma),
        valor: reais(pagamento.valorCentavos),
        estornado: pagamento.estornadoCentavos > 0,
      }));
  });

  /** A parcela da segunda via: a em aberto de vencimento mais próximo. */
  readonly parcelaEmAberto = computed(() => {
    const parcela = (this.recurso.dados()?.parcelas ?? [])
      .filter((item) => item.saldoCentavos > 0 && item.situacao !== 'cancelada')
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
    return parcela
      ? {
          id: parcela.id,
          saldoCentavos: parcela.saldoCentavos,
          texto: `${reais(parcela.saldoCentavos)}, vencimento em ${diaCompleto(parcela.vencimento)}`,
        }
      : null;
  });

  renovar(): Promise<boolean> {
    return this.executar(async () => {
      const contrato = await firstValueFrom(
        this.api.post('/api/app/contrato/renovar', undefined as never),
      );
      return `Plano renovado. Agora vale até ${diaCompleto(contrato.fim)}.`;
    }, 'Não é possível renovar este plano pelo app. Fale com a recepção.');
  }

  trancar(dias: number): Promise<boolean> {
    return this.executar(async () => {
      await firstValueFrom(this.api.post('/api/app/contrato/trancar', { dias }));
      return `Plano trancado por ${dias} dias. A vigência foi estendida pelo mesmo tempo.`;
    }, 'Não é possível trancar este plano pelo app. Fale com a recepção.');
  }

  trocarForma(forma: 'pix' | 'boleto'): Promise<boolean> {
    return this.executar(async () => {
      await firstValueFrom(this.api.put('/api/app/cobranca/forma-de-pagamento', { forma }));
      return `Forma de pagamento trocada para ${FORMAS[forma]}.`;
    });
  }

  /** Um dos cartões salvos passa a ser a forma de pagamento do plano (E5). */
  trocarParaCartao(cartaoId: string, final: string): Promise<boolean> {
    return this.executar(async () => {
      await firstValueFrom(
        this.api.put('/api/app/cobranca/forma-de-pagamento', { forma: 'cartao', cartaoId }),
      );
      return `Forma de pagamento trocada para o cartão final ${final}.`;
    });
  }

  /** Paga na hora o saldo da mensalidade em aberto com um cartão salvo (E5). */
  pagarComCartao(parcelaId: string, cartaoId: string, final: string): Promise<boolean> {
    return this.executar(async () => {
      const pagamento = await firstValueFrom(
        this.api.post(
          '/api/app/cobranca/parcelas/{id}/cartao',
          { cartaoId },
          { caminho: { id: parcelaId } },
        ),
      );
      return `Pagamento de ${reais(pagamento.valorCentavos)} aprovado no cartão final ${final}.`;
    });
  }

  /** A forma foi trocada por fora (cartão salvo já como forma): só recarrega. */
  recarregar(): Promise<void> {
    return this.recurso.carregar();
  }

  segundaVia(parcelaId: string, forma: 'pix' | 'boleto'): Promise<boolean> {
    return this.executar(async () => {
      this.cobranca.set(
        await firstValueFrom(
          this.api.post(
            '/api/app/cobranca/parcelas/{id}/segunda-via',
            { forma },
            { caminho: { id: parcelaId } },
          ),
        ),
      );
      return null;
    });
  }

  private async executar(acao: () => Promise<string | null>, conflito?: string): Promise<boolean> {
    if (this.ocupado()) {
      return false;
    }
    this.ocupado.set(true);
    this.recado.set(null);
    try {
      const texto = await acao();
      if (texto) {
        this.recado.set({ texto, erro: false });
        await this.recurso.carregar();
      }
      return true;
    } catch (erro) {
      // Sem texto próprio, o 409 traz a explicação da API (ex.: "Cartão recusado pelo emissor.").
      this.recado.set({
        texto: conflito ? mensagemDoErro(erro, { 409: conflito }) : mensagemDaRecusa(erro),
        erro: true,
      });
      return false;
    } finally {
      this.ocupado.set(false);
    }
  }
}

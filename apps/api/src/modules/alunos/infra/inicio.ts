import { Injectable } from '@nestjs/common';
import type {
  PendenciaDoInicio,
  ProvedorDePendencias,
  ProvedorDeResumoDoDia,
  ResumoDoDia,
} from '../../platform/application/inicio';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { Contratos } from '../application/contratos';
import { RepositorioDeAlunos } from '../application/portas';

const titulo = (dias: number): string =>
  dias === 0 ? 'Contrato vence hoje' : `Contrato vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`;

/** "Contrato vence em N dias": os contratos "A vencer" (próximo vencimento em até 7 dias). */
@Injectable()
export class ContratosAVencerNoInicio implements ProvedorDePendencias {
  readonly nome = 'alunos.contratos-a-vencer';
  readonly permissoes = ['alunos:ver'] as const;

  constructor(
    private readonly contratos: Contratos,
    private readonly alunos: RepositorioDeAlunos,
  ) {}

  async pendencias(): Promise<PendenciaDoInicio[]> {
    const aVencer = await this.contratos.aVencer();
    const resumos = await this.alunos.resumos(aVencer.map((item) => item.alunoId));
    return aVencer.map((item) => ({
      id: `contrato_a_vencer:${item.alunoId}`,
      tipo: 'contrato_a_vencer',
      prioridade: 'proxima',
      data: item.vencimento,
      titulo: titulo(item.dias),
      detalhe: `${resumos.get(item.alunoId)?.nome ?? ''}, plano ${item.planoNome.toLowerCase()}`,
      badge: 'Em breve',
      acao: { rotulo: 'Renovar', rota: `/alunos/${item.alunoId}/acompanhamento` },
    }));
  }
}

const bissexto = (ano: number): boolean => ano % 4 === 0 && (ano % 100 !== 0 || ano % 400 === 0);

/** Os `MM-DD` comemorados no dia: em ano comum, quem nasceu em 29/02 comemora em 28/02. */
export function diasDeAniversario(hoje: DataCivil): string[] {
  const doDia = hoje.slice(5);
  return doDia === '02-28' && !bissexto(Number(hoje.slice(0, 4))) ? [doDia, '02-29'] : [doDia];
}

/** "Aniversários" e "Aniversariantes" (primeiro nome) no bloco "Hoje na academia". */
@Injectable()
export class AniversariantesNoInicio implements ProvedorDeResumoDoDia {
  readonly nome = 'alunos.aniversariantes';
  readonly permissoes = ['alunos:ver'] as const;

  constructor(
    private readonly alunos: RepositorioDeAlunos,
    private readonly relogio: Relogio,
  ) {}

  async resumo(): Promise<ResumoDoDia> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const aniversariantes = await this.alunos.aniversariantes(diasDeAniversario(hoje));
    return {
      indicadores: [
        {
          chave: 'aniversarios',
          rotulo: 'Aniversários',
          valor: aniversariantes.length,
          ordem: 3,
        },
      ],
      etiquetas:
        aniversariantes.length === 0
          ? []
          : [
              {
                chave: 'aniversariantes',
                titulo: 'Aniversariantes',
                ordem: 1,
                itens: aniversariantes.map((aluno) => aluno.nome.split(' ')[0] ?? aluno.nome),
              },
            ],
    };
  }
}

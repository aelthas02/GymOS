import { Injectable } from '@nestjs/common';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { type Funcionario, RepositorioDeFuncionarios } from '../../funcionarios/application/portas';
import { type ConfiguracaoDeNutricao, validarConfiguracaoDeNutricao } from '../domain/agenda';
import { ConfiguracaoDaSaudeInvalidaError } from '../domain/configuracao';
import { RepositorioDeConfiguracaoDaSaude } from './portas';

const CARGO_DA_AGENDA = 'nutricionista';

export interface Nutricionista {
  id: string;
  nome: string;
}

export interface ConfiguracaoDaAgenda extends ConfiguracaoDeNutricao {
  /** Quem atende hoje (a escolhida ou, sem escolha, a primeira ativa); nulo sem nutricionista. */
  profissional: Nutricionista | null;
  /** As nutricionistas ativas, para a escolha. */
  profissionais: Nutricionista[];
}

/** A agenda da nutricionista: de quem é e as regras do bloco "Nutrição" de SaudeConfig. */
@Injectable()
export class AgendaDaNutricao {
  constructor(
    private readonly configuracoes: RepositorioDeConfiguracaoDaSaude,
    private readonly funcionarios: RepositorioDeFuncionarios,
    private readonly atividade: RegistroDeAtividade,
  ) {}

  regras(): Promise<ConfiguracaoDeNutricao> {
    return this.configuracoes.nutricao();
  }

  /** A escolhida, se ainda for uma nutricionista ativa; senão, a primeira ativa (A a Z). */
  async profissional(): Promise<Funcionario | null> {
    const { profissionalId } = await this.configuracoes.nutricao();
    const ativas = await this.nutricionistas();
    return ativas.find((f) => f.id === profissionalId) ?? ativas[0] ?? null;
  }

  async obter(): Promise<ConfiguracaoDaAgenda> {
    const config = await this.configuracoes.nutricao();
    const profissionais = (await this.nutricionistas()).map(({ id, nome }) => ({ id, nome }));
    return {
      ...config,
      profissional:
        profissionais.find((p) => p.id === config.profissionalId) ?? profissionais[0] ?? null,
      profissionais,
    };
  }

  async salvar(executor: Executor, entrada: ConfiguracaoDeNutricao): Promise<ConfiguracaoDaAgenda> {
    const nova = validarConfiguracaoDeNutricao(entrada);
    if (
      nova.profissionalId !== null &&
      !(await this.nutricionistas()).some((f) => f.id === nova.profissionalId)
    ) {
      throw new ConfiguracaoDaSaudeInvalidaError('Escolha uma nutricionista ativa da equipe.');
    }
    await this.configuracoes.salvarNutricao(nova);
    await this.atividade.registrar(executor, {
      acao: 'alterou-regras-de-saude',
      detalhe: `Nutrição: atendimento das ${nova.inicio} às ${nova.fim}, consulta de ${nova.duracaoMinutos} min, cancelamento até ${nova.cancelamentoSemPenalidadeHoras} h antes`,
    });
    return this.obter();
  }

  private nutricionistas(): Promise<Funcionario[]> {
    return this.funcionarios.ativosPorCargo([CARGO_DA_AGENDA]);
  }
}

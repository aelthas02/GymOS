import { validarEmail } from '@gymos/shared-validation';
import type { DadosDoFuncionario, Funcionario } from '../../equipe/models/equipe';
import { CARGOS } from '../../equipe/utils/apresentacao';

/** Uma pessoa do passo 3. Com `funcionarioId`, já foi cadastrada e convidada. */
export interface LinhaDePessoa {
  readonly chave: string;
  readonly funcionarioId: string | null;
  readonly nome: string;
  readonly cargo: string;
  readonly tipoDeAcessoId: string;
  /** Nome do tipo, para a linha já cadastrada. */
  readonly tipoDeAcesso: string;
  readonly email: string;
}

export function linhaVazia(chave: string): LinhaDePessoa {
  return {
    chave,
    funcionarioId: null,
    nome: '',
    cargo: '',
    tipoDeAcessoId: '',
    tipoDeAcesso: '',
    email: '',
  };
}

export function linhaDoFuncionario(funcionario: Funcionario): LinhaDePessoa {
  return {
    chave: funcionario.id,
    funcionarioId: funcionario.id,
    nome: funcionario.nome,
    cargo: funcionario.cargoNome,
    tipoDeAcessoId: funcionario.tipoDeAcesso?.id ?? '',
    tipoDeAcesso: funcionario.tipoDeAcesso?.nome ?? 'Sem acesso',
    email: funcionario.email ?? '',
  };
}

export function estaEmBranco(linha: LinhaDePessoa): boolean {
  return !linha.funcionarioId && !`${linha.nome}${linha.cargo}${linha.email}`.trim();
}

export function problemaDaPessoa(linha: LinhaDePessoa): string | null {
  if (linha.funcionarioId || estaEmBranco(linha)) {
    return null;
  }
  if (!linha.nome.trim()) {
    return 'Informe o nome.';
  }
  if (!linha.cargo.trim()) {
    return 'Informe o cargo.';
  }
  if (!linha.tipoDeAcessoId) {
    return 'Escolha o tipo de acesso.';
  }
  return validarEmail(linha.email.trim()) ? null : 'Informe um e-mail válido.';
}

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
}

/** O cargo digitado vira o do catálogo; um que não existe vira "Outro" com a descrição. */
export function cargoDoTexto(texto: string): Pick<DadosDoFuncionario, 'cargo' | 'cargoDescricao'> {
  const conhecido = CARGOS.find(
    (cargo) => cargo.value !== 'outro' && semAcento(cargo.label) === semAcento(texto),
  );
  return conhecido
    ? { cargo: conhecido.value, cargoDescricao: null }
    : { cargo: 'outro', cargoDescricao: texto.trim() };
}

export function dadosDaPessoa(linha: LinhaDePessoa): DadosDoFuncionario {
  return {
    nome: linha.nome.trim(),
    ...cargoDoTexto(linha.cargo),
    email: linha.email.trim(),
    tipoDeAcessoId: linha.tipoDeAcessoId,
  };
}

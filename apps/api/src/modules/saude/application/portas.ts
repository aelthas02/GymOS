import type { ConfiguracaoDePersonal } from '../domain/personal';
import type { DataCivil } from '../../platform/domain/relogio';
import type { Medidas } from '../domain/avaliacao';
import type { ConfiguracaoDeNutricao } from '../domain/agenda';
import type { ConfiguracaoDeAvaliacoes } from '../domain/configuracao';

// Portas da Saúde. Os repositórios rodam no contexto do tenant (RLS). Tudo o que é medida ou
// restrição está cifrado no banco: cada método diz o que decifra e o que registra no log.

/** O que se sabe da avaliação sem decifrar nada. */
export interface ResumoDaAvaliacao {
  id: string;
  alunoId: string;
  avaliadorId: string;
  data: DataCivil;
  mostrarNoApp: boolean;
  temRestricoes: boolean;
}

export interface Avaliacao extends ResumoDaAvaliacao, Medidas {
  restricoes: string | null;
  /** Exame que gerou as medidas ("Bioimpedância"). */
  tipo?: string | null;
}

export type NovaAvaliacao = Omit<Avaliacao, 'id' | 'temRestricoes'> & {
  registradaPorId: string | null;
  criadaEm: Date;
};

export interface PesoEGordura {
  pesoDecimos: number;
  gorduraDecimos: number | null;
}

export abstract class RepositorioDeAvaliacoes {
  abstract criar(avaliacao: NovaAvaliacao): Promise<ResumoDaAvaliacao>;
  /** Sem decifrar. */
  abstract resumo(id: string): Promise<ResumoDaAvaliacao | null>;
  /** A avaliação mais recente de cada aluno, da mais nova para a mais antiga. Sem decifrar. */
  abstract ultimasPorAluno(): Promise<ResumoDaAvaliacao[]>;
  /** As do aluno, da mais nova para a mais antiga. Sem decifrar. */
  abstract resumosDoAluno(alunoId: string): Promise<ResumoDaAvaliacao[]>;
  abstract contarEntre(de: DataCivil, ate: DataCivil): Promise<number>;
  /** As do intervalo (datas inclusive), da mais nova para a mais antiga. Sem decifrar. */
  abstract entre(de: DataCivil, ate: DataCivil): Promise<ResumoDaAvaliacao[]>;
  /**
   * Abre a avaliação: decifra tudo e grava no log de acesso um registro por campo sensível lido, em
   * nome de `quem`.
   */
  abstract abrir(id: string, quem: string): Promise<Avaliacao | null>;
  /**
   * Só o peso e a gordura das linhas da lista, decifrados. Grava no log de acesso, em nome de
   * `quem`, um registro por campo lido de cada aluno (num insert só).
   */
  abstract pesoEGorduraDaLista(
    ids: readonly string[],
    quem: string,
  ): Promise<Map<string, PesoEGordura>>;
  abstract contarDoAvaliador(avaliadorId: string): Promise<number>;
  abstract excluirDoAluno(alunoId: string): Promise<number>;
}

export abstract class RepositorioDeConfiguracaoDaSaude {
  /** Sem linha gravada, os padrões. */
  abstract avaliacoes(): Promise<ConfiguracaoDeAvaliacoes>;
  abstract salvarAvaliacoes(config: ConfiguracaoDeAvaliacoes): Promise<void>;
  abstract nutricao(): Promise<ConfiguracaoDeNutricao>;
  abstract salvarNutricao(config: ConfiguracaoDeNutricao): Promise<void>;
  abstract personal(): Promise<ConfiguracaoDePersonal>;
  abstract salvarPersonal(config: ConfiguracaoDePersonal): Promise<void>;
}

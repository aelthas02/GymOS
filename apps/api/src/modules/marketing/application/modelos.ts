import { Injectable } from '@nestjs/common';
import { validarModelo, type VariavelDeMensagem } from '@gymos/shared-templates';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { ResolvedorDeVariaveis } from '../../integracoes/application/resolvedor';
import { Relogio } from '../../platform/domain/relogio';
import {
  DadosDoMarketingInvalidosError,
  NaoEncontradoNoMarketingError,
  OperacaoDoMarketingNaoPermitidaError,
} from '../domain/erros';
import { type Publico, validarPublico } from '../domain/publico';
import { type CanalDeEnvio, montarMensagem, validarTextoDaMensagem } from '../domain/regras';
import {
  AlunosDoMarketing,
  type DadosDoModelo,
  type ModeloSalvo,
  RepositorioDeConfiguracaoDoMarketing,
  RepositorioDeModelos,
  TIPOS_DE_MODELO,
} from './portas';
import { PublicosDoMarketing } from './publicos';

/** Dados de mentira da prévia quando o público não tem ninguém. */
const EXEMPLO: Readonly<Record<VariavelDeMensagem, string>> = {
  nome: 'Camila',
  plano: 'Trimestral',
  vencimento: '22/11',
  professor: 'Rafael',
  valor: 'R$ 119,00',
  link: '',
};

export interface PreviaDaMensagem {
  /** Como sai para o aluno, com a assinatura e a opção de sair. */
  texto: string;
  /** Aluno usado na prévia; `null` quando os dados são de exemplo. */
  alunoNome: string | null;
}

/** Modelos de mensagem (MktMensagens.html) e a prévia resolvida pelo servidor. */
@Injectable()
export class ModelosDeMensagem {
  constructor(
    private readonly repositorio: RepositorioDeModelos,
    private readonly publicos: PublicosDoMarketing,
    private readonly resolvedor: ResolvedorDeVariaveis,
    private readonly alunos: AlunosDoMarketing,
    private readonly configuracao: RepositorioDeConfiguracaoDoMarketing,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  listar(): Promise<ModeloSalvo[]> {
    return this.repositorio.listar();
  }

  async obter(id: string): Promise<ModeloSalvo> {
    const modelo = await this.repositorio.porId(id);
    if (!modelo) {
      throw new NaoEncontradoNoMarketingError('Modelo');
    }
    return modelo;
  }

  async criar(executor: Executor, dados: DadosDoModelo): Promise<ModeloSalvo> {
    const validado = await this.validar(dados);
    const criado = await this.repositorio.criar(validado, this.relogio.agora());
    await this.atividade.registrar(executor, {
      acao: 'criou-modelo-de-mensagem',
      detalhe: criado.nome,
    });
    return criado;
  }

  async editar(executor: Executor, id: string, dados: DadosDoModelo): Promise<ModeloSalvo> {
    await this.obter(id);
    const editado = await this.repositorio.atualizar(id, await this.validar(dados, id));
    await this.atividade.registrar(executor, {
      acao: 'editou-modelo-de-mensagem',
      detalhe: editado.nome,
    });
    return editado;
  }

  async excluir(executor: Executor, id: string): Promise<void> {
    const modelo = await this.obter(id);
    await this.repositorio.excluir(id);
    await this.atividade.registrar(executor, {
      acao: 'excluiu-modelo-de-mensagem',
      detalhe: modelo.nome,
    });
  }

  /** Resolve as variáveis com o primeiro aluno do público (ou com dados de exemplo). */
  async previa(pedido: {
    texto: string;
    canal: CanalDeEnvio;
    publico?: Publico;
  }): Promise<PreviaDaMensagem> {
    const texto = validarTextoDaMensagem(pedido.texto);
    const { regras } = await this.configuracao.obter();
    const mensagem = montarMensagem(texto, regras, pedido.canal);
    const [alunoId] = pedido.publico
      ? (await this.publicos.resolver(validarPublico(pedido.publico))).comAceite
      : [];
    if (alunoId) {
      return {
        texto: await this.resolvedor.resolver(mensagem, 'marketing', alunoId),
        alunoNome: (await this.alunos.nomes([alunoId])).get(alunoId) ?? null,
      };
    }
    // Todas as variáveis conhecidas: o resolvedor não consulta nenhum cadastro.
    const { variaveis } = validarModelo(mensagem, 'marketing');
    return {
      texto: await this.resolvedor.resolver(
        mensagem,
        'marketing',
        '',
        Object.fromEntries(variaveis.map((variavel) => [variavel, EXEMPLO[variavel]])),
      ),
      alunoNome: null,
    };
  }

  private async validar(dados: DadosDoModelo, id?: string): Promise<DadosDoModelo> {
    const nome = dados.nome.trim();
    if (nome === '' || nome.length > 60) {
      throw new DadosDoMarketingInvalidosError('O nome do modelo tem de 1 a 60 caracteres.');
    }
    if (!TIPOS_DE_MODELO.includes(dados.tipo)) {
      throw new DadosDoMarketingInvalidosError('Tipo de modelo inválido.');
    }
    const outro = await this.repositorio.porNome(nome);
    if (outro && outro.id !== id) {
      throw new OperacaoDoMarketingNaoPermitidaError('Já existe um modelo com este nome.');
    }
    return {
      nome,
      tipo: dados.tipo,
      texto: validarTextoDaMensagem(dados.texto),
      publico: validarPublico(dados.publico),
    };
  }
}

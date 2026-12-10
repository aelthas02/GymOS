import { Injectable } from '@nestjs/common';
import { CONTATOS_VAZIOS, type ContatosDaAcademia, normalizarContatos } from '../domain/contatos';
import { Relogio } from '../domain/relogio';

/** Uma linha por tenant; quem chama já está no contexto do tenant. */
export abstract class RepositorioDeContatos {
  abstract obter(): Promise<ContatosDaAcademia | null>;
  abstract salvar(contatos: ContatosDaAcademia, agora: Date): Promise<ContatosDaAcademia>;
}

/** Contatos da academia (E1): lidos pela Ajuda do app e editados em Configurações. */
@Injectable()
export class ContatosDaAcademiaCasos {
  constructor(
    private readonly repositorio: RepositorioDeContatos,
    private readonly relogio: Relogio,
  ) {}

  async obter(): Promise<ContatosDaAcademia> {
    return (await this.repositorio.obter()) ?? CONTATOS_VAZIOS;
  }

  salvar(dados: ContatosDaAcademia): Promise<ContatosDaAcademia> {
    return this.repositorio.salvar(normalizarContatos(dados), this.relogio.agora());
  }
}

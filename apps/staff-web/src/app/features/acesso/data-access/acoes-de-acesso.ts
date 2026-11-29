import { inject, Injectable } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { map, type Observable } from 'rxjs';
import type { AlunoDaBusca, ContatoDeFrequencia, TipoDeBiometria } from '../models/acesso';

const SUGESTOES = 6;

/** Ações que partem de um aluno escolhido: busca, liberação manual e cadastro biométrico. */
@Injectable({ providedIn: 'root' })
export class AcoesDeAcesso {
  private readonly api = inject(CLIENTE_DA_API);

  buscarAlunos(busca: string): Observable<AlunoDaBusca[]> {
    return this.api
      .get('/api/alunos', { consulta: { busca, limite: SUGESTOES } })
      .pipe(map((pagina) => pagina.itens));
  }

  liberarManualmente(alunoId: string, motivo: string): Observable<Schemas['ResultadoDoAcessoDto']> {
    return this.api.post('/api/acesso/liberacao-manual', { alunoId, motivo });
  }

  /** Chama o aluno no WhatsApp; a recusa (sem consentimento, sem canal) vem no corpo. */
  chamarNoWhatsapp(alunoId: string): Observable<ContatoDeFrequencia> {
    return this.api.post('/api/acesso/frequencia/alunos/{alunoId}/whatsapp', undefined as never, {
      caminho: { alunoId },
    });
  }

  cadastrarBiometria(
    alunoId: string,
    tipo: TipoDeBiometria,
    dispositivoId: string,
  ): Observable<Schemas['CadastroBiometricoDto']> {
    return this.api.post('/api/acesso/cadastros-biometricos', { alunoId, tipo, dispositivoId });
  }
}

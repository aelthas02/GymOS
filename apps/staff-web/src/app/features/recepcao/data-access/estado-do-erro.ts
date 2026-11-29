import { HttpErrorResponse } from '@angular/common/http';
import type { EstadoDaTela } from '../models/recepcao';

export const estadoDoErro = (falha: unknown): EstadoDaTela =>
  falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro';

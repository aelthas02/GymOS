import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { mensagemVisivel } from '@gymos/shared-forms';

/** Mensagem do campo para o `ui-field`; os validadores desta tela trazem o próprio texto em `texto`. */
export function mensagemDoCampo(controle: AbstractControl, enviado: boolean): string | undefined {
  const visivel = mensagemVisivel(controle, enviado);
  if (visivel === null) {
    return undefined;
  }
  const proprio: unknown = controle.errors?.['texto'];
  return typeof proprio === 'string' ? proprio : visivel;
}

/** Campo de texto com um número inteiro na faixa (os limites são os da API). */
export function inteiroEntre(minimo: number, maximo: number): ValidatorFn {
  return (controle: AbstractControl): ValidationErrors | null => {
    const texto = String(controle.value ?? '');
    const numero = Number(texto);
    return /^\d+$/.test(texto) && numero >= minimo && numero <= maximo
      ? null
      : { texto: `Use um número de ${minimo} a ${maximo}.` };
  };
}

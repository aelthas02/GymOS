import type { AbstractControl, ValidationErrors } from '@angular/forms';
import { Validadores } from '@gymos/shared-forms';

/** "CPF ou e-mail": com "@" vale a regra do e-mail; sem, a do CPF. A máscara entrega só os dígitos. */
export function cpfOuEmail(controle: AbstractControl): ValidationErrors | null {
  return String(controle.value ?? '').includes('@')
    ? Validadores.email(controle)
    : Validadores.cpf(controle);
}

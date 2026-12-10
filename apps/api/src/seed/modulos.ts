import { seedDoAcesso } from './acesso';
import { seedDosAlunos } from './alunos';
import { seedDasAulas } from './aulas';
import { seedDosAvisos } from './avisos';
import { seedDosContatos } from './contatos';
import { seedDaDemo } from './demo';
import { seedDaForja } from './forja';
import { seedDosLancamentos } from './lancamentos';
import { seedDaLoja } from './loja';
import { seedDoMarketing } from './marketing';
import { seedDaNutricao } from './nutricao';
import { seedDaSaude } from './saude';
import { seedDosLeads } from './leads';
import { seedDosFuncionarios } from './funcionarios';
import { seedDaAutenticacao } from './autenticacao';
import type { ModuloDeSeed } from './modulo-de-seed';
import { seedDasNotas } from './notas';
import { seedDosPagamentos } from './pagamentos';
import { seedDoPersonal } from './personal';
import { seedDosTreinos } from './treinos';
import { seedDasParcelas } from './parcelas';
import { seedDaPlataforma } from './plataforma';
import { seedDoVolume } from './volume';

/**
 * Módulos de seed registrados (T35). O dono de cada domínio acrescenta o seu aqui, ao criar
 * `seed/<dominio>.ts`, declarando `dependeDe`. O runner ordena (`pnpm seed`).
 *
 * O módulo `alunos` (T15a) cria também os planos e os contratos; `parcelas` e `pagamentos` são da cobrança (T19); `funcionarios` é do T26a; `notas` é do fiscal (T20); `treinos` é do T25; `lancamentos` é do financeiro (T21); `aulas` é do T28; `loja`, do T29; `saude`, do T30a; `nutricao`, do T30b; `personal`, do T30c; `leads`, do T22; `marketing`, do T31a; `demo` (academia de demonstração, isolada da Ritmo), do D1; `forja` (2ª academia de exemplo do login único, com o Lucas nas duas); `contatos` (contatos da academia na Ajuda do app), do E1; `volume` (alunos fictícios com 3 meses de histórico na Ritmo, na Forja e na demo, para os relatórios), do E7.
 */
export const MODULOS_DE_SEED: readonly ModuloDeSeed[] = [
  seedDaPlataforma,
  seedDaAutenticacao,
  seedDosFuncionarios,
  seedDosAlunos,
  seedDasParcelas,
  seedDosPagamentos,
  seedDosAvisos,
  seedDoAcesso,
  seedDasNotas,
  seedDosTreinos,
  seedDosLancamentos,
  seedDasAulas,
  seedDaLoja,
  seedDaSaude,
  seedDaNutricao,
  seedDoPersonal,
  seedDosLeads,
  seedDoMarketing,
  seedDaDemo,
  seedDaForja,
  seedDosContatos,
  seedDoVolume,
];

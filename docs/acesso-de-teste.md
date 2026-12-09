# Acesso de teste no login (TEMPORÁRIO, REMOVER ANTES DA PRODUÇÃO)

A tela `/entrar` do painel mostra o bloco "Acesso de teste", com um botão por papel que entra com os usuários fictícios do seed; ele só aparece com `acessoDeTeste: true`, ligado no `environment.dev.ts` e no `environment.demo.ts` (a demonstração pública de `deploy/demo`) do painel (nos builds de produção e staging o `perfis.ts` é trocado por `perfis.vazio.ts`, então as credenciais não vão no pacote).

Os botões funcionam sem subdomínio (login único): a equipe da Ritmo só tem acesso a uma academia e entra direto. No mesmo bloco há dois links para o app do aluno: "Aluno (app)" (`?demo=1`, entra na academia demo) e "Aluno em 2 academias" (`?teste=duas-academias`, faz o login normal do Lucas Andrade e cai na tela "Escolha a academia").

## App do aluno

- "Entrar com conta de teste" e o link mágico entram na academia demo (D2), ligados pela API com `DEMO_LOGIN_ENABLED` (ver o README). A academia demo fica fora do login único: não aparece na escolha nem na troca.
- "Aluno em 2 academias": login normal com o aluno do seed que tem cadastro na Ritmo e na Forja Fitness. Aparece só com `acessoDeTeste: true` (`environment.dev.ts` e `environment.demo.ts` do app); nos builds de produção e staging o `conta-em-duas-academias.ts` é trocado por `conta-em-duas-academias.vazio.ts`.

| Conta                                            | Senha       | O que mostra                                             |
| ------------------------------------------------ | ----------- | -------------------------------------------------------- |
| `lucas.andrade@email.com` (CPF `428.715.903-97`) | `gymos1234` | Escolha entre Ritmo e Forja; "Mais › Trocar de academia" |
| `pedro.almeida@email.com`                        | `gymos1234` | Só a Ritmo: entra direto                                 |
| equipe `*@academiaritmo.com`                     | `gymos1234` | Só a Ritmo: entra direto no painel                       |

"Lembrar a última academia neste aparelho" guarda só o id da academia (`gymos.aluno.ultima-academia` e `gymos.painel.ultima-academia` no `localStorage`): no próximo login com 2+ academias, entra direto nela. Para ver a escolha de novo, desmarque ao escolher ou apague a chave.

## Como remover

Painel: apague a pasta `apps/staff-web/src/app/features/entrada/components/acesso-de-teste` e, no `project.json` do painel, as entradas de `fileReplacements` que apontam para ela; no `entrar.page.ts`, tire os dois imports (`environment` e `AcessoDeTeste`), o item em `imports`, o bloco `@if (acessoDeTeste)` do template e os membros `acessoDeTeste` e `entrarDeTeste`.

App do aluno: apague a pasta `apps/student-app/src/app/features/entrada/components/acesso-de-teste` e as entradas de `fileReplacements` que apontam para ela; no `entrar.page.ts`, tire os imports `environment` e `CONTA_EM_DUAS_ACADEMIAS`, o botão "Aluno em 2 academias", o membro `contaEmDuasAcademias` e o trecho `?teste=duas-academias` do construtor.

Por fim, apague o campo `acessoDeTeste` de `libs/shared/ambiente/src/lib/app-environment.ts` e dos `environment.*.ts` dos dois apps, este arquivo e a menção no README. Os usuários do seed (inclusive a nutricionista, o acesso do Rafael ao app, a Forja e o Lucas) podem ficar.

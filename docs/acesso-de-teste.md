# Acesso de teste no login do painel (TEMPORÁRIO, REMOVER ANTES DA PRODUÇÃO)

A tela `/entrar` do painel mostra o bloco "Acesso de teste", com um botão por papel que entra com os usuários fictícios do seed; ele só aparece com `acessoDeTeste: true`, ligado no `environment.dev.ts` e no `environment.demo.ts` (a demonstração pública de `deploy/demo`) do painel (nos builds de produção e staging o `perfis.ts` é trocado por `perfis.vazio.ts`, então as credenciais não vão no pacote).

O app do aluno não tem mais esse bloco: no lugar dele há o botão "Entrar com conta de teste" e o link mágico da academia demo (D2), ligados pela API com `DEMO_LOGIN_ENABLED` (ver o README).

Para remover do painel: apague a pasta `apps/staff-web/src/app/features/entrada/components/acesso-de-teste` e, no `project.json` do painel, as entradas de `fileReplacements` que apontam para ela; no `entrar.page.ts`, tire os dois imports (`environment` e `AcessoDeTeste`), o item em `imports`, o bloco `@if (acessoDeTeste)` do template e os membros `acessoDeTeste` e `entrarDeTeste`; por fim, apague o campo `acessoDeTeste` de `libs/shared/ambiente/src/lib/app-environment.ts` e dos `environment.*.ts` do painel, este arquivo e a menção no README. Os usuários do seed (inclusive a nutricionista e o acesso do Rafael ao app) e o proxy de dev podem ficar.

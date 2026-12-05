# Demonstração do GymOS num VPS

Demonstração pública em <https://gynos.2b.app.br>, com **dados fictícios**. Não é produção.

| Endereço | O que é                                      |
| -------- | -------------------------------------------- |
| `/`      | Painel da equipe                             |
| `/app/`  | App do aluno (build com `base-href /app/`)   |
| `/api`   | API; sondas em `/api/health/live` e `/ready` |

Os endereços antigos em `/aluno/` redirecionam para `/app/`.

Entre pelo bloco "Acesso de teste" do login, ou com `admin@academiaritmo.com` (painel) e
`pedro.almeida@email.com` (app do aluno), senha `gymos1234`.

> **As senhas são públicas.** Qualquer pessoa entra como administrador e altera os dados. Nunca
> cadastre dados reais. Para voltar ao estado inicial, use [Zerar os dados](#zerar-os-dados).

## O que roda

Stack Swarm `gymosapp` ([docker-stack.yml](docker-stack.yml)), num nó só, atrás do Traefik que já
existe no servidor (rede externa `peconnet`, entrypoint `websecure`, resolver
`letsencryptresolver`).

- `gymosapp-db` (Postgres 16) e `gymosapp-redis` (Redis 7): volumes próprios, só na rede interna.
- `gymosapp-migrar`: cria papéis e banco, aplica as migrações e roda o seed na primeira subida.
  Termina e fica em `0/1`; é o esperado.
- `gymosapp-api`: API com as filas no mesmo processo (`FILAS_PROCESSAR=true`).
- `gymosapp-web`: nginx com o painel e o app do aluno.

**Perfil `APP_ENV=demo`** (com `NODE_ENV=production`): aceita os adapters fake, a chave mestra local,
o seed e a página de pagamento simulada. `TENANT_PADRAO=ritmo` escolhe a academia, porque o domínio
não tem subdomínio. O `x-tenant`, o `x-relogio` e a API de teste do E2E continuam fechados. Sem
`OPERACAO_API_KEY`, não há endpoint interno de operação nem painel de filas.

**Limites:** nada é enviado de verdade (e-mail, push, WhatsApp, redes, cobrança, nota fiscal), e os
arquivos enviados ficam em memória: somem quando a API reinicia. Não há backup.

## Regras do servidor

O servidor tem outras stacks em produção, inclusive uma `gymos` antiga. Mexa **só** na stack
`gymosapp` e nas imagens `gymosapp-*`. Não altere o Traefik nem a rede `peconnet`, e **nunca** rode
`docker system prune`, `docker image prune` ou `docker volume prune`.

Mantenha o prefixo `gymosapp-` em todo serviço novo: o nome curto vira alias DNS na `peconnet`, onde
outras stacks já usam `api`, `web` e `db`.

## Subir

Pré-requisitos: DNS de `gynos.2b.app.br` apontando para o servidor, Docker em Swarm e o Traefik.

```sh
git clone https://github.com/aelthas02/GymOS /opt/gymosapp/src
cd /opt/gymosapp/src
git switch feat/deploy-demo-vps   # ou main, depois do merge
sh deploy/demo/publicar.sh
docker service logs -f gymosapp_gymosapp-migrar   # até "Banco pronto."
docker stack services gymosapp
```

O [publicar.sh](publicar.sh) gera os segredos em `/opt/gymosapp/.env` (modo 600) na primeira vez,
constrói as imagens com a tag do commit e envia a stack. Guarde uma cópia desse arquivo: sem ele o
banco fica inacessível e os campos cifrados, ilegíveis.

Conferir:

```sh
curl -fsS https://gynos.2b.app.br/api/health/ready
curl -fsS https://gynos.2b.app.br/api/auth/staff/login \
  -H 'content-type: application/json' \
  -d '{"email":"admin@academiaritmo.com","senha":"gymos1234"}'
```

## Atualizar

```sh
cd /opt/gymosapp/src
git pull --ff-only
sh deploy/demo/publicar.sh
```

A tag nova atualiza os serviços e roda de novo o `gymosapp-migrar`, que aplica as migrações novas.
O seed não se repete. As imagens antigas ficam no servidor; para apagar uma, cite a tag:
`docker image rm gymosapp-api:<tag> gymosapp-web:<tag> gymosapp-tools:<tag>`.

Para voltar a uma versão: `git switch --detach <commit>` e `sh deploy/demo/publicar.sh`. Isso não
desfaz migrações.

## Zerar os dados

Apaga **tudo** o que foi alterado na demonstração e roda o seed de novo.

```sh
docker stack rm gymosapp
# espere os contêineres saírem: docker ps --filter name=gymosapp_
docker volume rm gymosapp_pgdata gymosapp_redisdata gymosapp_estado
cd /opt/gymosapp/src && sh deploy/demo/publicar.sh
```

## Remover

```sh
docker stack rm gymosapp
# espere os contêineres saírem: docker ps --filter name=gymosapp_
docker volume rm gymosapp_pgdata gymosapp_redisdata gymosapp_estado
docker image ls --format '{{.Repository}}:{{.Tag}}' | grep '^gymosapp-' | xargs -r docker image rm
rm -rf /opt/gymosapp
```

#!/bin/sh
# Sobe ou atualiza a demonstração. Roda NO SERVIDOR, a partir do clone em /opt/gymosapp/src:
#   sh deploy/demo/publicar.sh
# Só mexe na stack gymosapp e nas imagens gymosapp-*.
set -eu

RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
SEGREDOS=${GYMOSAPP_ENV:-/opt/gymosapp/.env}
cd "$RAIZ"

# Segredos: gerados aqui, uma única vez, e nunca versionados. Perder o arquivo com o volume do banco
# no lugar deixa o banco inacessível e os campos cifrados ilegíveis.
if [ ! -f "$SEGREDOS" ]; then
  if docker volume inspect gymosapp_pgdata >/dev/null 2>&1; then
    echo "Erro: o volume gymosapp_pgdata existe, mas $SEGREDOS não. Restaure o arquivo." >&2
    exit 1
  fi
  (
    umask 077
    {
      for nome in DB_SENHA_ADMIN DB_SENHA_MIGRATOR DB_SENHA_APP REDIS_SENHA AUTH_JWT_SECRET \
        PAGAMENTOS_WEBHOOK_SEGREDO FISCAL_WEBHOOK_SEGREDO MENSAGERIA_WEBHOOK_SEGREDO; do
        printf '%s=%s\n' "$nome" "$(openssl rand -hex 32)"
      done
      printf 'CHAVE_MESTRA_LOCAL=%s\n' "$(openssl rand -base64 32)"
    } >"$SEGREDOS"
  )
  echo "Segredos gerados em $SEGREDOS."
fi

# Segredos que chegaram depois da primeira subida: acrescentados ao arquivo, sem tocar nos outros.
if ! grep -q '^DEMO_ALUNO_SENHA=' "$SEGREDOS"; then
  (umask 077 && printf 'DEMO_ALUNO_SENHA=%s\n' "$(openssl rand -hex 16)" >>"$SEGREDOS")
  echo "DEMO_ALUNO_SENHA acrescentada a $SEGREDOS."
fi

TAG=$(git rev-parse --short=12 HEAD)
echo "Construindo as imagens gymosapp-*:$TAG"
export DOCKER_BUILDKIT=1
docker build -f docker/api.Dockerfile --target build -t "gymosapp-tools:$TAG" .
docker build -f docker/api.Dockerfile --build-arg RELEASE="$TAG" -t "gymosapp-api:$TAG" .
docker build -f deploy/demo/web.Dockerfile --build-arg RELEASE="$TAG" -t "gymosapp-web:$TAG" .

set -a
# shellcheck disable=SC1090
. "$SEGREDOS"
GYMOSAPP_TAG=$TAG
set +a

# --resolve-image never: as imagens são locais (nó único), não há registro para consultar.
docker stack deploy --detach=true --resolve-image never -c deploy/demo/docker-stack.yml gymosapp

echo 'Stack enviada. Acompanhe com:'
echo '  docker stack services gymosapp'
echo '  docker service logs -f gymosapp_gymosapp-migrar'

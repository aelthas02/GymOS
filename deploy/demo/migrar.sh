#!/bin/sh
# Roda dentro da imagem gymosapp-tools (estágio `build` do docker/api.Dockerfile). Idempotente:
# papéis, banco e migrações a cada subida; o seed completo só enquanto não tiver terminado uma vez, e o
# da academia demo (idempotente) em toda subida, para chegar também a servidores semeados antes dela.
set -eu
cd /repo

# Na primeira subida o Postgres ainda pode estar iniciando.
tentativa=0
until node dist/apps/api/gymos.js preparar-banco; do
  tentativa=$((tentativa + 1))
  [ "$tentativa" -ge 30 ] && exit 1
  sleep 3
done

(cd apps/api && /repo/node_modules/.bin/prisma migrate deploy)

if [ -f /estado/seed-ok ]; then
  echo 'Seed completo já aplicado; semeando só a academia demo.'
  node dist/apps/api/gymos.js seed --modulo demo
else
  node dist/apps/api/gymos.js seed
  date -u +%FT%TZ > /estado/seed-ok
fi
echo 'Banco pronto.'

# syntax=docker/dockerfile:1
# Front da demonstração: painel em / e app do aluno em /aluno/ num nginx só. Contexto: raiz do repo.
#   docker build -f deploy/demo/web.Dockerfile --build-arg RELEASE=abc1234 -t gymosapp-web:abc1234 .

FROM node:26-slim AS build
ARG RELEASE=dev
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV CI=true
ENV NX_DAEMON=false
RUN npm install -g pnpm@12.21.0
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile
RUN pnpm nx build staff-web --configuration=demo --skip-nx-cache \
    "--define.GYMOS_RELEASE='\"${RELEASE}\"'"
RUN pnpm nx build student-app --configuration=demo --skip-nx-cache \
    "--define.GYMOS_RELEASE='\"${RELEASE}\"'"

FROM nginx:1.29-alpine AS runtime
COPY deploy/demo/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/dist/apps/staff-web/browser /usr/share/nginx/html
COPY --from=build /repo/dist/apps/student-app/browser /usr/share/nginx/html/aluno
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1

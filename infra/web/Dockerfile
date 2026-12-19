# RepTile web client: build the static PWA, serve it with nginx.
# Build context is the repository root:
#   docker build -f infra/web/Dockerfile -t reptile-web .

FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /repo
ENV HUSKY=0 \
    CI=true
# Manifests first, so the dependency layer is cached between builds.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Node 26 has no corepack: install the pnpm pinned in packageManager.
RUN npm install -g "$(node -p 'require("./package.json").packageManager')"
COPY patches ./patches
COPY apps/client/package.json apps/client/
COPY packages/shared/package.json packages/shared/
COPY packages/exercise-data/package.json packages/exercise-data/
RUN pnpm install --frozen-lockfile --filter "@reptile/client..."
COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/client ./apps/client
ARG VITE_API_ORIGIN
RUN pnpm --filter @reptile/client build

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY infra/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/client/dist /usr/share/nginx/html
COPY --chmod=755 infra/web/configure.sh /docker-entrypoint.d/40-reptile.sh
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --start-interval=1s CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1

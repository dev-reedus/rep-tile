FROM node:26-alpine AS deps
WORKDIR /repo
ENV HUSKY=0 CI=true
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY packages/exercise-data/package.json packages/exercise-data/
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
RUN npm install -g "$(node -p 'require("./package.json").packageManager')" \
    && pnpm install --frozen-lockfile --prod --filter @reptile/server...

FROM node:26-alpine
WORKDIR /repo/apps/server
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001
COPY --from=deps /repo /repo
COPY packages/exercise-data/src /repo/packages/exercise-data/src
COPY packages/shared/src /repo/packages/shared/src
COPY apps/server/src ./src
COPY apps/client/public/icons/icon-192.png /repo/apps/client/public/icons/icon-192.png
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=6s --start-period=10s --start-interval=1s CMD wget -qO /dev/null http://127.0.0.1:3001/health || exit 1
CMD ["node", "src/main.ts", "--operations"]

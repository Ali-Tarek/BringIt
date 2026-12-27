# syntax=docker/dockerfile:1

FROM node:24-slim AS build
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@12.31.0 --activate
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json

RUN pnpm install --frozen-lockfile

COPY . .

FROM node:24-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

COPY --from=build --chown=node:node /app /app

USER node
WORKDIR /app/apps/api

EXPOSE 4000

# Prisma 8's deploy command is `db migrate` (the spec's `migrate deploy`).
CMD ["sh", "-c", "set -eu && ./node_modules/.bin/prisma db migrate --db \"$DATABASE_URL\" --no-advance-ref && exec ./node_modules/.bin/tsx src/index.ts"]

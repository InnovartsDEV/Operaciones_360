# Build context is the repo root (needed for the pnpm workspace + @repo/shared):
#   docker build -f apps/web/Dockerfile -t authmodule-web --build-arg VITE_API_URL=https://api.example.com .
#
# VITE_API_URL is baked into the JS bundle at build time (Vite convention) —
# rebuild the image if it needs to change, it can't be swapped at container
# start like a backend env var.

FROM node:24.22.1-bookworm-slim AS base
RUN corepack enable
WORKDIR /repo

FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/typescript-config/package.json packages/typescript-config/package.json
COPY packages/eslint-config/package.json packages/eslint-config/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS build
ARG VITE_API_URL=http://localhost:3000
ARG VITE_CARTO_API_KEY
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_CARTO_API_KEY=$VITE_CARTO_API_KEY
COPY . .
RUN pnpm --filter @repo/shared build
RUN pnpm --filter web build

FROM nginx:1.27-alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80

# Build from the repo root:  docker build -f apps/api/Dockerfile -t ulimihub-api .
#
# Note: there is deliberately NO .env in the image (see .dockerignore).
# All configuration arrives as real environment variables from Docker Compose,
# so container-network URLs (postgres:5432, redis:6379, minio:9000) always win
# over the host-local ones in .env.
FROM node:22-alpine AS build
WORKDIR /repo

# Dependency layer: only manifests are copied, so `npm ci` stays cached
# until a package.json actually changes.
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace apps/api --include-workspace-root

COPY apps/api apps/api
# npm runs workspace scripts with cwd set to the workspace dir, so `prisma
# generate` picks up ./prisma/schema.prisma and `nest build` emits ./dist.
RUN npm run build -w apps/api

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production

# Prisma's musl (Alpine) engine links against libssl.
RUN apk add --no-cache openssl

# node_modules carries the generated Prisma client plus the prisma CLI that
# the entrypoint uses to apply migrations.
COPY --from=build /repo/node_modules node_modules
COPY --from=build /repo/apps/api/dist dist
COPY --from=build /repo/apps/api/prisma prisma
COPY --from=build /repo/apps/api/package.json package.json
COPY apps/api/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

RUN chmod +x /usr/local/bin/docker-entrypoint.sh && chown -R node:node /app

USER node
EXPOSE 3000

# Liveness only: the DB-backed /health/ready route is used by Compose to gate
# startup ordering, but a container healthcheck should not fail just because
# the database blipped.
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/api/v1/health/live" >/dev/null || exit 1

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/main"]

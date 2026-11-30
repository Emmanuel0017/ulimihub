# Build from the repo root:  docker build -f apps/web/Dockerfile -t ulimihub-web .
#
# Two stages: build the Vite bundle with Node, then serve the static output
# with nginx. The container never runs Node at runtime.
FROM node:22-alpine AS build
WORKDIR /repo

# Dependency layer: manifests only, so `npm ci` stays cached.
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace apps/web --include-workspace-root

COPY apps/web apps/web
# Workspace scripts run with cwd set to apps/web, so vite emits ./dist.
RUN npm run build -w apps/web

FROM nginx:1.27-alpine AS run
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1/" >/dev/null || exit 1

# Ulimihub

Shared agricultural digital services platform: web PWA, Android (offline-first), SMS, one NestJS API.

## Layout

```
apps/api      NestJS + Prisma + PostgreSQL/PostGIS
apps/web      React + Vite + Tailwind (PWA)
apps/mobile   Flutter + Drift (see its README)
infra/        Postgres init scripts
```

## First run

```bash
cp .env.example .env
npm install
npm run infra:up          # Postgres+PostGIS, Redis, MinIO (+ bucket)
npm run db:generate
npm run api:dev           # http://localhost:3000/api/docs
npm run web:dev           # http://localhost:5173
```

Check `GET /api/v1/health/ready`: it should report the PostGIS version.

## Running the whole stack in Docker

The compose file has two layers:

| Command | What starts |
| --- | --- |
| `npm run infra:up` | Postgres+PostGIS, Redis, MinIO — **only** the infra |
| `npm run stack:up` | The above **plus** the API and web containers |

```bash
cp .env.example .env      # once
npm run stack:up          # build + start everything
```

| Service | URL |
| --- | --- |
| Web (nginx) | http://localhost:8080 |
| API | http://localhost:3000/api/docs |
| MinIO console | http://localhost:9001 |

The `app` profile keeps `docker compose up -d` meaning "infra only", so the
host-run workflow above still works. Other useful commands:

```bash
npm run stack:logs        # tail api + web logs
npm run stack:ps          # container status
npm run stack:down        # stop everything (volumes survive)
npm run infra:reset       # stop and WIPE the database volume
```

Notes:

- The API container applies pending migrations on startup using
  `DATABASE_URL_MIGRATE` (owner role), then runs as the app role
  (`DATABASE_URL`) so RLS stays enforced. See the roles table below.
- `web` proxies `/api/*` to the `api` service over the compose network, so the
  browser only ever talks to one origin. There is no `localhost` inside a
  container — the API is reached at `http://api:3000`.
- The Flutter app is **not** containerised: Android builds need the Android
  SDK and iOS builds need macOS/Xcode. The API is published on port 3000, so
  reach it from an emulator at `http://10.0.2.2:3000` (physical device: use
  your LAN IP).
- `apps/api/Dockerfile` and `apps/web/Dockerfile` are both built from the repo
  root, so the build context includes the workspace manifests.

## Database roles (important for RLS)

Two roles are created on first boot of the Postgres volume:

| Role | Used for | Notes |
| --- | --- | --- |
| `ulimihub_owner` | Prisma migrations (`DATABASE_URL_MIGRATE`) | Owns tables, bypasses RLS unless `FORCE` is set |
| `ulimihub_app` | API runtime (`DATABASE_URL`) | Not owner, not superuser, `NOBYPASSRLS`: RLS applies |

If you change role names or passwords, run `npm run infra:reset` (this wipes local data).

> Prisma CLI reads `DATABASE_URL`. For migrations, run with the owner URL, e.g.
> `DATABASE_URL=$DATABASE_URL_MIGRATE npm run db:migrate`. Phase 1 wraps this in a script.

## Conventions

- UUID primary keys, client-generated where records are syncable
- `organisationId` on every tenant-owned table; RLS on all of them
- `version` integer on syncable entities
- All side-effecting endpoints accept an idempotency key
- Spatial columns via `Unsupported("geometry(...)")` and `$queryRaw`

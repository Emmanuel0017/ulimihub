#!/bin/sh
set -e

# Apply pending migrations with the OWNER role, then start the API with the
# APP role. Keeping the two separate is what makes Row-Level Security
# actually effective: the app role is NOBYPASSRLS, the owner role is not
# used by the running app.
if [ -n "${DATABASE_URL_MIGRATE:-}" ] && [ -d /app/prisma/migrations ]; then
  echo "==> applying migrations (owner role)"
  DATABASE_URL="${DATABASE_URL_MIGRATE}" /app/node_modules/.bin/prisma migrate deploy
else
  echo "==> no migrations to apply (skipped)"
fi

echo "==> starting API on :${PORT:-3000}"
exec "$@"

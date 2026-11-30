import { useEffect, useState } from 'react';

type Health = { status: string; postgis?: string } | null;

export function App() {
  const [health, setHealth] = useState<Health>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/health/ready')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setHealth)
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <main className="min-h-screen grid place-items-center bg-green-50 p-6">
      <div className="max-w-md w-full rounded-xl bg-white p-6 shadow">
        <h1 className="text-2xl font-semibold text-green-800">Ulimihub</h1>
        <p className="mt-1 text-sm text-gray-600">Phase 0 scaffold: web &rarr; API &rarr; PostGIS</p>
        <p className="mt-4 text-sm">
          API:{' '}
          {error ? (
            <span className="text-red-600">unreachable ({error})</span>
          ) : health ? (
            <span className="text-green-700">ready, PostGIS {health.postgis}</span>
          ) : (
            'checking...'
          )}
        </p>
      </div>
    </main>
  );
}

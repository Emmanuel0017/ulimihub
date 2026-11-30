import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('reports liveness', () => {
    const c = new HealthController({} as never);
    expect(c.live().status).toBe('ok');
  });

  it('reports PostGIS version when the database is reachable', async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ postgis: '3.4 USE_GEOS=1' }]) };
    const c = new HealthController(prisma as never);
    await expect(c.ready()).resolves.toEqual({ status: 'ok', postgis: '3.4 USE_GEOS=1' });
  });

  it('returns 503 when the database is down', async () => {
    const prisma = { $queryRaw: jest.fn().mockRejectedValue(new Error('boom')) };
    const c = new HealthController(prisma as never);
    await expect(c.ready()).rejects.toThrow();
  });
});

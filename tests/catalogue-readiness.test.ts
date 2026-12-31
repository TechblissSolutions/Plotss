import { beforeEach, describe, expect, it, vi } from 'vitest';

const { probe } = vi.hoisted(() => ({ probe: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ isSupabaseConfigured: true }));
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({ rpc: () => ({ select: () => ({ limit: probe }) }) }),
}));
vi.mock('@/lib/features', () => ({ getFeatures: vi.fn() }));
vi.mock('@/lib/db/cities', () => ({ cityMatches: vi.fn() }));

describe('catalogue readiness concurrency', () => {
  beforeEach(() => {
    vi.resetModules();
    probe.mockReset();
  });

  it('shares one pending probe and keeps the successful TTL', async () => {
    const { isDbReady } = await import('@/lib/db/listings');
    const pending = Promise.withResolvers<{ error: null }>();
    probe.mockReturnValue(pending.promise);
    const attempts = Array.from({ length: 8 }, () => isDbReady());
    const reads = probe.mock.calls.length;
    pending.resolve({ error: null });
    await Promise.allSettled(attempts);
    expect(reads).toBe(1);
    await expect(Promise.all(attempts)).resolves.toEqual(Array(8).fill(true));
    await expect(isDbReady()).resolves.toBe(true);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it('propagates a failed read to concurrent callers and retries the next call', async () => {
    const { isDbReady } = await import('@/lib/db/listings');
    probe.mockResolvedValueOnce({ error: { code: 'TEMPORARY' } }).mockResolvedValue({ error: null });
    const outcomes = await Promise.allSettled([isDbReady(), isDbReady()]);
    expect(outcomes.map(({ status }) => status)).toEqual(['rejected', 'rejected']);
    await expect(isDbReady()).resolves.toBe(true);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it('starts a new probe after the existing freshness interval', async () => {
    const { isDbReady } = await import('@/lib/db/listings');
    probe.mockResolvedValue({ error: null });
    const clock = vi.spyOn(Date, 'now').mockReturnValue(100_000);
    try {
      await isDbReady();
      clock.mockReturnValue(129_999);
      await isDbReady();
      expect(probe).toHaveBeenCalledTimes(1);
      clock.mockReturnValue(130_000);
      await isDbReady();
      expect(probe).toHaveBeenCalledTimes(2);
    } finally {
      clock.mockRestore();
    }
  });
});

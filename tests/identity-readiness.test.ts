import { beforeEach, describe, expect, it, vi } from 'vitest';
import { verifiedCallbackDestination } from '@/lib/identity/callback';

const state = vi.hoisted(() => ({ session: vi.fn(), rpc: vi.fn(), write: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/session', () => ({ getSession: state.session }));
vi.mock('@/lib/db/listings', () => ({ isDbReady: () => true }));
vi.mock('@/lib/supabase/server', () => ({ createSessionClient: () => ({ rpc: state.rpc }) }));
vi.mock('@/lib/identity/runtime', () => ({ clerkRuntime: () => null }));
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: () => ({ from: () => ({
  update: state.write,
  upsert: state.write,
}) }) }));

const platform = await import('@/app/(app)/self-actions');

beforeEach(() => {
  vi.resetAllMocks();
  state.session.mockResolvedValue({ id:'local-account', name:'Example user', phone:undefined, canBuy:true,
    canSell:true, isOnboarded:true, brokerId:'internal-agency', isAdmin:false });
});

describe('local account handling', () => {
  it('preserves the exact callback destinations and requires a code exchange for password recovery', () => {
    expect(verifiedCallbackDestination('/dashboard/broker', true)).toBe('/dashboard/broker');
    expect(verifiedCallbackDestination('/reset-password', true)).toBe('/reset-password');
    expect(verifiedCallbackDestination('/reset-password', false)).toBeUndefined();
    expect(verifiedCallbackDestination(null, true)).toBeUndefined();
    expect(verifiedCallbackDestination('/unknown', true)).toBeUndefined();
  });

  it('calls the scoped transaction and declines updates when it is unavailable', async () => {
    state.rpc.mockResolvedValue({ data:null, error:{ message:'Unavailable' } });
    await expect(platform.deleteAccountAction()).resolves.toEqual({ error:'Could not update your account. Try again.' });
    await expect(platform.selfRemoveCapabilityAction('can_sell')).resolves.toEqual({ ok:false, error:'Could not update your account. Try again.' });
    expect(state.rpc.mock.calls).toEqual([
      ['plotss_change_own_account',{operation:'delete'}],
      ['plotss_change_own_account',{operation:'disable-seller'}],
    ]);
    expect(state.write).not.toHaveBeenCalled();
  });

  it('blocks deletion while the verified account owns live or pending inventory', async () => {
    state.rpc.mockResolvedValue({ data:'active-listings', error:null });
    await expect(platform.deleteAccountAction()).resolves.toEqual({ error:'Remove or archive all active listings first.' });
    expect(state.write).not.toHaveBeenCalled();
  });

  it('exports a verified self summary and refuses a signed-out user', async () => {
    await expect(platform.exportAccountSummary()).resolves.toEqual({ ok:true, account:{ id:'local-account', name:'Example user', phone:null,
      canBuy:true,canSell:true,isOnboarded:true } });
    state.session.mockResolvedValue(null);
    await expect(platform.exportAccountSummary()).resolves.toEqual({ ok:false, error:'Not authenticated.' });
  });
});

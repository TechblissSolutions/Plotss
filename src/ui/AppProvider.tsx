'use client';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { Session } from '@/lib/types';
import { openAuth } from '@/components/AuthModal';
import { isSupabaseBrowserConfigured, supabaseBrowser } from '@/lib/supabase/client';
import { useClerkBrowserSession } from '@/components/PlotssAuthProvider';
import './v2/inside.css';
import { Header } from './components/Header';
import { useData } from './data/DataProvider';
import { loadSavedIds, mergeSaved, setSaved } from '@/app/(site)/saved-actions';
import { continueEnquiry } from '@/app/(site)/enquiry-continuation-actions';
import { removeTabContinuation } from '@/lib/enquiry-continuation';
import { restoreComparison } from '@/app/(site)/industrial-land-actions';
import { TrackingProvider } from './tracking/TrackingProvider';
import { Footer } from './components/Footer';
import { CompareTray } from './components/CompareTray';
import type { Listing, ScreenId, UserRole } from './types';

const PATHS: Record<ScreenId, (slug?: string) => string> = {
  home: () => '/',
  search: () => '/search',
  property_detail: (s) => `/listing/${s}`,
  post_property: () => '/post-listing',
  buyer_dashboard: () => '/dashboard/buyer',
  seller_dashboard: () => '/dashboard/seller',
  broker_dashboard: () => '/dashboard/broker',
  admin_panel: () => '/admin/listings',
  broker_profile: (s) => `/broker/${s ?? 'broker-1'}`,
};

function screenFromPath(p: string): ScreenId {
  if (p === '/') return 'home';
  if (p.startsWith('/search')) return 'search';
  if (p.startsWith('/listing/')) return 'property_detail';
  if (p.startsWith('/post-listing')) return 'post_property';
  if (p.startsWith('/dashboard/seller')) return 'seller_dashboard';
  if (p.startsWith('/dashboard/broker')) return 'broker_dashboard';
  if (p.startsWith('/dashboard')) return 'buyer_dashboard';
  if (p.startsWith('/broker')) return 'broker_profile';
  return 'home';
}

type Ctx = {
  navigate: (screen: ScreenId, slug?: string) => void;
  push: (url: string) => void;
  session: Session | null;
  visualReview: boolean;
  isLoggedIn: boolean;
  role: UserRole;
  openAuth: () => void;
  savedIds: string[];
  toggleSave: (id: string) => void;
  compared: Listing[];
  toggleCompare: (l: Listing) => void;
  clearCompare: () => void;
};
const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside AppProvider');
  return c;
};

const GUEST_SAVED_KEY = 'plotss-guest-saved';

function readGuestSaved(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(GUEST_SAVED_KEY) ?? '[]');
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function AppShell({ session, children, bay04 = false, visualReview = false }: { session: Session | null; children: React.ReactNode; bay04?: boolean; visualReview?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const { features } = useData();
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [compared, setCompared] = useState<Listing[]>([]);
  const compareKey = bay04 && !visualReview ? `plotss-compare:${session?.id ?? 'guest'}` : null;
  const compareRevision = useRef(0);

  useEffect(() => {
    if (!compareKey) return;
    let active = true;
    const revision = compareRevision.current;
    try {
      const raw = sessionStorage.getItem(compareKey);
      if (!raw) return;
      const ids: unknown = JSON.parse(raw);
      if (!Array.isArray(ids) || !ids.length || ids.length > 3) return;
      void restoreComparison(ids).then(entries => {
        if (active && revision === compareRevision.current) setCompared(entries);
      }).catch(() => {});
    } catch { /* Comparison still works when session storage is blocked. */ }
    return () => { active = false; };
  }, [compareKey]);

  const navigate = useCallback((screen: ScreenId, slug?: string) => {
    router.push(PATHS[screen](slug));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [router]);

  const accountId = isSupabaseBrowserConfigured ? session?.id : undefined;
  useEffect(() => {
    if (visualReview) return;
    if (!accountId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSavedIds(readGuestSaved());
      return;
    }
    let dead = false;
    (async () => {
      const guest = readGuestSaved().slice(0, 50);
      const server = await loadSavedIds();
      if (dead) return;
      const imported = guest.length ? await mergeSaved(accountId, guest) : null;
      if (dead) return;
      if (imported) {
        const transferred = new Set(guest);
        try { localStorage.setItem(GUEST_SAVED_KEY, JSON.stringify(readGuestSaved().filter((id) => !transferred.has(id)))); } catch { /* storage blocked */ }
      }
      setSavedIds([...new Set([...server, ...(imported ?? [])])]);
    })().catch(() => { /* Keep account saves private if loading fails. */ });
    return () => { dead = true; };
  }, [accountId, visualReview]);

  const toggleSave = useCallback((id: string) => {
    const on = !savedIds.includes(id);
    const next = on ? [...savedIds, id] : savedIds.filter((x) => x !== id);
    setSavedIds(next);
    if (accountId) {
      setSaved(id, on).then((result) => {
        if (!result?.ok) {
          // Revert optimistic update on failure
          setSavedIds((prev) => on ? prev.filter((x) => x !== id) : [...prev, id]);
        }
      }).catch(() => {
        setSavedIds((prev) => on ? prev.filter((x) => x !== id) : [...prev, id]);
      });
    } else if (!visualReview) {
      try { localStorage.setItem(GUEST_SAVED_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
    }
  }, [savedIds, accountId, visualReview]);

  const changeComparison = useCallback((next: Listing[]) => {
    compareRevision.current++;
    setCompared(next);
    if (!compareKey) return;
    try { sessionStorage.setItem(compareKey, JSON.stringify(next.map(item => item.id))); }
    catch { /* Comparison remains available in this page. */ }
  }, [compareKey]);
  const toggleCompare = useCallback((l: Listing) => {
    if (compared.some(item => item.id === l.id)) changeComparison(compared.filter(item => item.id !== l.id));
    else if (compared.length < 3) changeComparison([...compared, l]);
  }, [compared, changeComparison]);
  const clearCompare = useCallback(() => changeComparison([]), [changeComparison]);

  const clerk = useClerkBrowserSession();
  const logout = useCallback(async () => {
    if (clerk) return clerk.signOut();
    if (isSupabaseBrowserConfigured) {
      const held = removeTabContinuation();
      if (held) await continueEnquiry(held, 'discard').catch(() => {});
      const { error } = await supabaseBrowser().auth.signOut();
      if (error) return;
    } else if (!(await fetch('/api/dev-login', { method: 'DELETE' })).ok) return;
    // Start a fresh document after signing out of a shared browser.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/');
  }, [clerk]);

  const role = (session?.role ?? 'buyer') as UserRole;
  const openAccount = useCallback(() => {
    if (visualReview) router.push('/login');
    else openAuth();
  }, [visualReview, router]);
  const value = useMemo<Ctx>(() => ({
    navigate, push: (url: string) => router.push(url), session, visualReview, isLoggedIn: Boolean(session), role, openAuth: visualReview ? openAccount : openAuth, savedIds, toggleSave,
    compared, toggleCompare, clearCompare,
  }), [navigate, router, session, role, visualReview, openAccount, savedIds, toggleSave, compared, toggleCompare, clearCompare]);

  return (
    <AppCtx.Provider value={value}>
      <a href="#market-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-60 focus:rounded-sm focus:bg-white focus:p-3">Skip to content</a>
      <Header
        currentScreen={screenFromPath(pathname)}
        onNavigate={navigate}
        userRole={role}
        isLoggedIn={Boolean(session)}
        onOpenAuth={visualReview ? openAccount : openAuth}
        onLogout={logout}
        savedCount={savedIds.length}
        bay04={bay04}
      />
      <div id="market-content"
        data-edition={visualReview && pathname !== '/' && !pathname.startsWith('/review')
          ? (pathname.startsWith('/city/') ? 'region' : pathname.startsWith('/blog/') ? 'story' : pathname.split('/')[1]) : undefined} tabIndex={-1} className={bay04 ? "bay04-public flex-1" : "flex-1"}>{children}</div>
      {!visualReview && <TrackingProvider features={features} signedIn={Boolean(session)} staff={session?.role === "admin"} />}
      <Footer onNavigate={navigate} bay04={bay04} />
      <CompareTray
        selectedPlots={compared}
        onRemovePlot={id => changeComparison(compared.filter(item => item.id !== id))}
        onClearAll={clearCompare}
        bay04={bay04}
        onSelectForDetail={(slug) => navigate('property_detail', slug)}
      />
    </AppCtx.Provider>
  );
}

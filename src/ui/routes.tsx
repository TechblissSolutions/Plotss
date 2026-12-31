'use client';
import React from 'react';
import { revealContactAction, submitEnquiryAction, trackViewAction } from '@/app/(site)/actions';
import { readListingObservation } from '@/app/(site)/match/actions';
import { useRefreshAt } from '@/lib/use-refresh-at';
import { useRouter } from 'next/navigation';
import { generateDescriptionAction, parseQueryAction } from '@/app/(site)/ai-actions';
import { abandonListingUpload, submitListingAction } from '@/app/(site)/post-listing/actions';
import { isSupabaseBrowserConfigured, supabaseBrowser, supabaseBrowserForToken } from '@/lib/supabase/client';
import { useClerkBrowserSession } from '@/components/PlotssAuthProvider';
import { useData } from './data/DataProvider';
import { track } from './tracking/tracker';
import type { Listing } from './types';
import type { WarehouseDetails } from '@/lib/warehouse';
import type { LandDetail } from '@/lib/industrial-land';
import type { SearchPageResult } from '@/lib/search-query';
import { parseQueryRules } from '@/lib/search';
import { useApp } from './AppProvider';
import { HomeScreen } from './screens/HomeScreen';
import { SearchScreen } from './screens/SearchScreen';
import { PropertyDetailScreen } from './screens/PropertyDetailScreen';
import { PostPropertyScreen, type SubmitFiles, type SubmitPayload } from './screens/PostPropertyScreen';
import { BrokerProfileScreen } from './screens/BrokerProfileScreen';


export function HomeRoute({ opening }: { opening?: React.ReactNode }) {
  const a = useApp();
  return (
    <HomeScreen
      opening={opening}
      onNavigate={a.navigate}
      onSearchQuerySubmit={(q) => a.push(`/search?q=${encodeURIComponent(q)}`)}
      onSearchFilters={(params) => a.push(`/search?${params}`)}
      savedIds={a.savedIds}
      onToggleSave={a.toggleSave}
      onAddToCompare={a.toggleCompare}
      comparedIds={a.compared.map((p) => p.id)}
    />
  );
}

export function SearchRoute({ q, filters, result }: { q?: string; filters?: Record<string, string>; result?: SearchPageResult | null }) {
  const a = useApp();
  return (
    <SearchScreen
      initialQuery={q ?? ''}
      onParseQuery={a.visualReview ? async (text) => parseQueryRules(text) : parseQueryAction}
      initialFilters={filters}
      initialResult={result}
      onSelectListing={(slug) => a.navigate('property_detail', slug)}
      onNavigate={a.navigate}
      onUnlockContact={(l) => (a.isLoggedIn ? a.navigate('property_detail', l.slug) : a.openAuth())}
      savedIds={a.savedIds}
      onToggleSave={a.toggleSave}
      comparedListings={a.compared}
      onToggleCompare={a.toggleCompare}
    />
  );
}

export function DetailRoute({ slug, listing: fresh, warehouse, land, buyerRequest, ask }: {
  slug: string; listing?: Listing; warehouse?: WarehouseDetails; land?: LandDetail;
  buyerRequest?: import('@/lib/verification').AvailabilityRequest | null;
  ask?: import('@/lib/enquiry-questions').QuestionId | 'details';
}) {
  const a = useApp();
  const { listings } = useData();
  const router = useRouter();
  const [contact, setContact] = React.useState<{ name: string; phone: string } | null>(null);
  const [unlocking, setUnlocking] = React.useState(false);
  const [error, setError] = React.useState('');
  const [observation, setObservation] = React.useState<import('@/lib/verification').ListingVerification>();
  const original = fresh ?? listings.find((l) => l.slug === slug);
  const listing = React.useMemo(() => original && observation?.id === original.id ? { ...original, verification: observation } : original,
    [original, observation]);
  const activeId = original?.id;
  const refreshAvailability = React.useCallback(() => {
    if (!activeId) return;
    void readListingObservation(activeId).then((current) => {
      if (current) setObservation(current);
      else router.refresh();
    }).catch(() => { router.refresh(); });
  }, [activeId, router]);
  useRefreshAt(listing?.verification?.checkAt, refreshAvailability, Boolean(listing?.verification?.checkAt !== undefined));

  // Count one view per browser session per listing.
  React.useEffect(() => {
    if (!listing || a.visualReview) return;
    try {
      const key = `viewed:${listing.id}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch { /* storage blocked: count anyway */ }
    void trackViewAction(listing.id);
  }, [listing, a.visualReview]);

  React.useEffect(() => { if (listing) track('listing_view', listing.slug); }, [listing]);

  const unlock = async (l: Listing) => {
    if (!a.isLoggedIn) return a.openAuth();
    setUnlocking(true); setError('');
    try {
      const r = await revealContactAction(l.id);
      if (r.ok) setContact({ name: r.name, phone: r.phone });
      else setError(r.error);
    } catch {
      setError('Could not unlock the contact. Try again.');
    } finally {
      setUnlocking(false);
    }
  };

  return (
    <>
      {error && <div className="bg-clay text-ivory text-center text-sm py-2" role="alert">{error}</div>}
      <PropertyDetailScreen
        slug={slug}
        listingData={listing}
        warehouse={warehouse}
        land={land}
        buyerRequest={buyerRequest}
        ask={ask}
        accountId={a.session?.id}
        canMatch={Boolean(a.session?.canBuy)}
        onNavigate={a.navigate}
        onOpenAuth={a.openAuth}
        isContactUnlocked={Boolean(contact)}
        contact={contact}
        unlocking={unlocking}
        onUnlockContact={unlock}
        onSubmitEnquiry={async (l, input) => {
          if (!a.isLoggedIn) { a.openAuth(); return { ok: false, error: 'Sign in to send an enquiry.' }; }
          return submitEnquiryAction(l.id, input);
        }}
        savedIds={a.savedIds}
        onToggleSave={a.toggleSave}
      />
    </>
  );
}

export function PostRoute() {
  const a = useApp();
  const clerk = useClerkBrowserSession();

  /** Uploads photos (public bucket) and documents (private bucket) into the user's own folder, then saves the listing. */
  const submit = async (payload: SubmitPayload, files: SubmitFiles) => {
    const uploaded: { attempt: string; photos: string[]; docs: { name: string; path: string }[] } = {
      attempt: crypto.randomUUID(), photos: [], docs: [],
    };
    const recover = async (error: string) => {
      try {
        const { slug } = await abandonListingUpload(uploaded.attempt);
        if (slug) return { slug };
      } catch { /* A staged file is safer to retain when its commit state is unknown. */ }
      return { error };
    };
    if (isSupabaseBrowserConfigured && (files.photos.length || files.docs.length)) {
      const sb = clerk ? supabaseBrowserForToken(clerk.getToken) : supabaseBrowser();
      const accountId = clerk ? a.session?.id : (await sb.auth.getUser()).data.user?.id;
      if (!accountId) return { error: 'Please sign in again.' };
      const ext = (f: File) => (f.name.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5);
      for (const f of files.photos) {
        const path = `${accountId}/listing-${uploaded.attempt}/${crypto.randomUUID()}.${ext(f)}`;
        const { error } = await sb.storage.from('listing-photos').upload(path, f, { contentType: f.type });
        if (error) return recover('Photo upload failed. Check the selected file and try again.');
        uploaded.photos.push(sb.storage.from('listing-photos').getPublicUrl(path).data.publicUrl);
      }
      for (const d of files.docs) {
        const path = `${accountId}/listing-${uploaded.attempt}/${crypto.randomUUID()}.${ext(d.file)}`;
        const { error } = await sb.storage.from('listing-docs').upload(path, d.file, { contentType: d.file.type });
        if (error) return recover('Document upload failed. Check the selected file and try again.');
        uploaded.docs.push({ name: d.name, path });
      }
    }
    try {
      const result = await submitListingAction(payload, uploaded);
      return 'error' in result ? recover(result.error) : result;
    } catch {
      return recover('The response was interrupted. Check your seller dashboard before retrying.');
    }
  };

  return (
    <PostPropertyScreen
      onNavigate={a.navigate}
      isLoggedIn={a.isLoggedIn}
      onRequireAuth={a.openAuth}
      defaultPhone={a.session?.phone?.replace(/^\+91/, '') ?? ''}
      canChooseAgency={Boolean(a.session?.agencyPermissions && a.session.canSell && a.session.agencyInventory)}
      draftDashboard={a.session?.isBrokerStaff && (!a.session.agencyPermissions || !a.session.canSell) ? '/dashboard/broker' : '/dashboard/seller'}
      onSubmitListing={submit}
      onGenerateDescription={generateDescriptionAction}
    />
  );
}

export function BrokerRoute({ id }: { id: string }) {
  const a = useApp();
  return (
    <BrokerProfileScreen
      brokerId={id}
      onNavigate={a.navigate}
    />
  );
}


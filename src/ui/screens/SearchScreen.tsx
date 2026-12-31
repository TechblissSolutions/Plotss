'use client';
import { ListingsMap } from '../components/ListingsMap';
import Link from 'next/link';
import { NearMe } from '../components/NearMe';
import { distanceKm, formatKm, listingPoint, mapsHref, type Origin, type Point } from '@/lib/geo';
import { track } from '../tracking/tracker';
import { comparableAskingAmount, listingTransactionLabel, type BillingPeriod } from '@/lib/marketplace';
import React, { useState, useMemo, useCallback } from 'react';
import { useHydrated } from '@/lib/use-hydrated';
import { useRefreshAt } from '@/lib/use-refresh-at';
import { normalizeSearch, type SearchPageResult } from '@/lib/search-query';
import { Listing, ListingType, ScreenId, ParsedQuery } from '../types';
import { useData } from '../data/DataProvider';
import { ListingPhoto } from '../components/ListingPhoto';
import { ListingDecisionPreview } from '../components/ListingDecisionPreview';
import { isWarehouseRental } from '@/lib/warehouse';
import { MarketDialog } from '../components/MarketDialog';
import { AvailabilityLabel } from '../components/PropertyVerification';
import { T } from '@/ui/content';
import {
  Search,
  X,
  SlidersHorizontal,
  MapPin,
  LayoutGrid,
  ListFilter,
  Heart,
  Map as MapIcon,
} from 'lucide-react';

type SortBy = 'match' | 'price_asc' | 'price_desc' | 'area_desc' | 'newest' | 'nearest';
const EMPTY_LISTINGS: Listing[] = [];

interface SearchScreenProps {
  initialQuery?: string;
  /** Server-side AI (or rule) parser for the natural-language box. */
  onParseQuery?: (q: string) => Promise<ParsedQuery | null>;
  initialType?: ListingType;
  initialFilters?: Record<string, string>;
  initialResult?: SearchPageResult | null;
  onSelectListing: (slug: string) => void;
  onNavigate: (screen: ScreenId) => void;
  onUnlockContact: (listing: Listing) => void;
  savedIds: string[];
  onToggleSave: (id: string) => void;
  comparedListings: Listing[];
  onToggleCompare: (listing: Listing) => void;
}

export const SearchScreen: React.FC<SearchScreenProps> = ({
  initialQuery = '',
  onParseQuery,
  initialType,
  initialFilters = {},
  initialResult,
  onSelectListing,
  onUnlockContact,
  savedIds,
  onToggleSave,
  comparedListings,
  onToggleCompare,
}) => {
  const { listings: ALL_LISTINGS, features, cityList } = useData();
  // Natural language query & parsed chips
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [activeChips, setActiveChips] = useState<string[]>([]);
  const [parsing, setParsing] = useState(false);
  const pendingSearch = React.useRef('');

  // Filter Sidebar State
  const [selectedCity, setSelectedCity] = useState<string>(initialFilters.city || 'All');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialFilters.category || 'All');
  const [selectedListingType, setSelectedListingType] = useState<ListingType | 'All'>(
    ({ sale: 'Buy', rent: 'Rent', lease: 'Lease' } as const)[initialFilters.type as 'sale' | 'rent' | 'lease'] ?? initialType ?? 'All'
  );
  const [maxBudgetCr, setMaxBudgetCr] = useState(Number(initialFilters.budgetCr) || 0);
  const [rentBudget, setRentBudget] = useState(initialFilters.rentBudget || '');
  const [period, setPeriod] = useState<BillingPeriod | ''>(initialFilters.period === 'month' || initialFilters.period === 'year' ? initialFilters.period : '');
  const [minAreaAcres, setMinAreaAcres] = useState(Number(initialFilters.minAcres) || 0);
  const [minUsable, setMinUsable] = useState(initialResult ? initialFilters.minUsable ?? '' : '');
  const [landFilters, setLandFilters] = useState({
    landOnly: initialFilters.landOnly === '1' ? '1' : '', minPlotSqm: initialFilters.minPlotSqm ?? '',
    minFrontage: initialFilters.minFrontage ?? '', minApproach: initialFilters.minApproach ?? '', landTenure: initialFilters.landTenure ?? '',
  });
  const [selectedZone, setSelectedZone] = useState<string>(initialFilters.zone || 'All');
  const [verifiedOnly, setVerifiedOnly] = useState(initialFilters.verified === '1');
  const [recentOnly, setRecentOnly] = useState(initialFilters.recent === '1');
  const [sortBy, setSortBy] = useState<SortBy>((initialFilters.sort as SortBy) || 'match');
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [radiusKm, setRadiusKm] = useState(0);
  const changeOrigin = (o: Origin | null) => { setOrigin(o); setSortBy(o ? 'nearest' : 'match'); };
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'map'>(initialFilters.view === 'map' || initialFilters.view === 'list' ? initialFilters.view : 'grid');
  const mapMemory = React.useRef<{ center: [number, number]; zoom: number }>(null);
  const [mapFocus, setMapFocus] = useState<(Point & { label: string }) | null>(null);
  const listViewButton = React.useRef<HTMLButtonElement>(null);
  const hydrated = useHydrated();

  // Remove a parsed AI chip and undo the filter it set
  const handleRemoveChip = (chip: string) => {
    setActiveChips((prev) => prev.filter((c) => c !== chip));
    if (chip === selectedCity) setSelectedCity('All');
    else if (chip === selectedCategory) setSelectedCategory('All');
    else if (chip.startsWith('For ')) setSelectedListingType('All');
    else if (chip.includes('Cr')) setMaxBudgetCr(0);
    else if (chip.includes('Acres')) setMinAreaAcres(0);
  };

  // Turn a natural-language query into filters using the server parser (AI when configured, rules otherwise).
  const runParse = async (text: string) => {
    if (!text.trim() || !onParseQuery) return;
    setParsing(true);
    const p = await onParseQuery(text);
    setParsing(false);
    if (!p) { setActiveChips([text.slice(0, 24)]); return; }
    const chips: string[] = [];
    const cityOpt = p.city ? cityList.find((c) => c.slug === p.city || c.slug.startsWith(p.city!))?.name : undefined;
    if (cityOpt) { setSelectedCity(cityOpt); chips.push(cityOpt); }
    if (p.category) { const cat = p.category[0].toUpperCase() + p.category.slice(1); setSelectedCategory(cat); chips.push(cat); }
    if (p.listing_type) { const t = ({ sale: 'Buy', lease: 'Lease', rent: 'Rent' } as Record<string, ListingType>)[p.listing_type]; if (t) { setSelectedListingType(t); chips.push('For ' + t); } }
    if (p.maxPrice && p.listing_type !== 'rent' && p.listing_type !== 'lease') {
      const cr = +(p.maxPrice / 1e7).toFixed(2); setMaxBudgetCr(Math.max(0.1, cr)); chips.push('Under ₹' + cr + 'Cr');
    }
    const acres = p.minAcres ?? p.targetAcres;
    if (acres) { setMinAreaAcres(Math.floor(acres * 10) / 10); chips.push(Math.floor(acres * 10) / 10 + '+ Acres'); }
    if (p.zone) chips.push(p.zone);
    setActiveChips(chips.length ? chips : [text.slice(0, 24)]);
  };
  // Parse the query from the URL once on load (async: state is set after the server responds).
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  React.useEffect(() => { if (initialQuery && !initialFilters.filtered) { pendingSearch.current = initialQuery.slice(0, 80); void runParse(initialQuery); } }, []);

  const draftFilters = useMemo(() => ({
      city: selectedCity === 'All' ? '' : selectedCity, category: selectedCategory === 'All' ? '' : selectedCategory,
      type: { All: '', Buy: 'sale', Rent: 'rent', Lease: 'lease' }[selectedListingType],
      budgetCr: maxBudgetCr ? String(maxBudgetCr) : '', rentBudget, period, minAcres: minAreaAcres ? String(minAreaAcres) : '',
      minUsable: selectedListingType !== 'Buy' && (selectedCategory === 'All' || selectedCategory === 'Warehousing') ? minUsable : '',
      ...(selectedCategory === 'All' || selectedCategory === 'Industrial' ? landFilters : {}),
      zone: selectedZone === 'All' ? '' : selectedZone, verified: verifiedOnly ? '1' : '', recent: recentOnly ? '1' : '', sort: sortBy === 'match' ? '' : sortBy,
  }), [selectedCity, selectedCategory, selectedListingType, maxBudgetCr, rentBudget, period, minAreaAcres, minUsable, landFilters, selectedZone, verifiedOnly, recentOnly, sortBy]);
  const [filterSheet, setFilterSheet] = useState<{ start: typeof draftFilters; restore: () => void }>();
  const filters = filterSheet?.start ?? draftFilters;

  function openFilters() {
    setFilterSheet({ start: filters, restore: () => {
      setSelectedCity(selectedCity);
      setSelectedCategory(selectedCategory);
      setSelectedListingType(selectedListingType);
      setMaxBudgetCr(maxBudgetCr);
      setRentBudget(rentBudget);
      setPeriod(period);
      setMinAreaAcres(minAreaAcres);
      setMinUsable(minUsable);
      setLandFilters(landFilters);
      setSelectedZone(selectedZone);
      setVerifiedOnly(verifiedOnly);
      setRecentOnly(recentOnly);
      setActiveChips(activeChips);
    } });
  }

  function dismissFilters() {
    filterSheet?.restore();
    setFilterSheet(undefined);
  }
  const firstPageKey = JSON.stringify(normalizeSearch({ ...initialFilters, page: undefined }));
  const changed = JSON.stringify(normalizeSearch(filters)) !== firstPageKey || Boolean(origin);
  const requestFilters = useMemo(() => ({
    ...filters, ...(origin ? { lat: origin.lat, lng: origin.lng, radius: radiusKm } : {}),
  }), [filters, origin, radiusKm]);
  const requestKey = JSON.stringify(requestFilters);
  const [loaded, setLoaded] = useState<{ key: string; result: SearchPageResult | null }>();
  const [nearPage, setNearPage] = useState<{ key: string; page: number }>();
  const requestedPage = !changed ? initialResult?.page ?? 1 : origin && nearPage?.key === requestKey ? nearPage.page : 1;
  const pageKey = requestKey + ':' + requestedPage;
  const remote = Boolean(initialResult);
  const [observationCycle, setObservationCycle] = useState(0);
  const current = loaded?.key === pageKey ? loaded.result : changed ? undefined : initialResult;
  const loading = remote && current === undefined;
  const nextCheck = current?.listings.reduce<string | null>((next, listing) => {
    const candidate = listing.verification?.checkAt;
    return candidate && (next === null || Date.parse(candidate) < Date.parse(next)) ? candidate : next;
  }, null);
  const observeAgain = useCallback(() => setObservationCycle((cycle) => cycle + 1), []);
  useRefreshAt(nextCheck, observeAgain, remote);

  React.useEffect(() => {
    if (!remote || (!changed && observationCycle === 0)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/marketplace-search', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filters: { ...JSON.parse(requestKey), page: requestedPage } }), signal: controller.signal,
        });
        const result: SearchPageResult | null = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) setLoaded({ key: pageKey, result });
      } catch {
        if (!controller.signal.aborted) setLoaded({ key: pageKey, result: null });
      }
    }, 150);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [remote, changed, requestKey, requestedPage, pageKey, observationCycle]);

  React.useEffect(() => {
    if (window.location.pathname !== '/search') return;
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(filters)) {
      if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
    }
    if (changed) url.searchParams.delete('page');
    if (Object.values(filters).some(Boolean)) url.searchParams.set('filtered', '1'); else url.searchParams.delete('filtered');
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
  }, [filters, changed]);

  function changeView(view: 'grid' | 'list' | 'map') {
    setViewMode(view);
    const url = new URL(window.location.href);
    if (view === 'grid') url.searchParams.delete('view'); else url.searchParams.set('view', view);
    window.history.replaceState(window.history.state, '', url);
  }

  function pageHref(page: number) {
    const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => Boolean(value)));
    if (initialQuery) params.set('q', initialQuery);
    if (params.size > 0) params.set('filtered', '1');
    if (page > 1) params.set('page', String(page));
    if (viewMode !== 'grid') params.set('view', viewMode);
    return '/search' + (params.size ? '?' + params.toString() : '');
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    pendingSearch.current = searchQuery.slice(0, 80);
    void runParse(searchQuery);
  };

  const handleResetFilters = () => {
    setSelectedCity('All');
    setSelectedCategory('All');
    setSelectedListingType('All');
    setMaxBudgetCr(0);
    setRentBudget('');
    setPeriod('');
    setMinAreaAcres(0);
    setMinUsable('');
    setLandFilters({ landOnly: '', minPlotSqm: '', minFrontage: '', minApproach: '', landTenure: '' });
    setSelectedZone('All');
    setVerifiedOnly(false);
    setRecentOnly(false);
    setActiveChips([]);
  };

  // Match score = how well a listing fits what the buyer asked for (only criteria they set count).
  const matchOf = useCallback((l: Listing): number => {
    const checks: [number, number][] = [];
    if (selectedCity !== 'All') checks.push([30, (l.cityName ?? l.city) === selectedCity ? 1 : 0]);
    if (selectedCategory !== 'All') checks.push([20, l.category === selectedCategory ? 1 : 0]);
    if (selectedListingType !== 'All') checks.push([10, l.listingType === selectedListingType ? 1 : 0]);
    if (maxBudgetCr > 0 && l.listingType === 'Buy') { const r = l.price / 1e7 / maxBudgetCr; checks.push([25, r <= 1 ? 1 - Math.max(0, r - 0.6) * 0.5 : Math.max(0, 1 - (r - 1) * 3)]); }
    if (minAreaAcres > 0) checks.push([15, Math.min(1, (l.areaUnit === 'Sq.Ft' ? l.area / 43560 : l.areaUnit === 'Guntas' ? l.area / 40 : l.area) / minAreaAcres)]);
    if (!checks.length) return 0;
    const total = checks.reduce((a, [w]) => a + w, 0);
    return Math.round((checks.reduce((a, [w, x]) => a + w * x, 0) / total) * 100);
  }, [selectedCity, selectedCategory, selectedListingType, maxBudgetCr, minAreaAcres]);

  const kmFrom = useCallback((l: Listing): number | null => {
    if (!origin) return null;
    const p = listingPoint(l);
    return p ? distanceKm(origin, p) : null;
  }, [origin]);

  // Filter listings
  const demoListings = useMemo(() => {
    if (remote) return [];
    return ALL_LISTINGS.filter((item) => {
      if (selectedCity !== 'All' && (item.cityName ?? item.city) !== selectedCity) return false;
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (selectedListingType !== 'All' && item.listingType !== selectedListingType) return false;
      if (selectedZone !== 'All' && item.zoneType !== selectedZone) return false;
      if (verifiedOnly && !item.verified) return false;
      const acres = item.areaUnit === 'Sq.Ft' ? item.area / 43560 : item.areaUnit === 'Guntas' ? item.area / 40 : item.area;
      if (acres < minAreaAcres) return false;
      if (maxBudgetCr && item.listingType === 'Buy' && item.price / 1e7 > maxBudgetCr) return false;
      if ((selectedListingType === 'Rent' || selectedListingType === 'Lease') && rentBudget && period) {
        const price = item.askingTerms && comparableAskingAmount(item.askingTerms, period);
        if (price == null || price > Number(rentBudget)) return false;
      }
      if (origin && radiusKm > 0) {
        const p = listingPoint(item);
        if (!p || distanceKm(origin, p) > radiusKm) return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === 'match') return matchOf(b) - matchOf(a);
      if (sortBy === 'price_asc' || sortBy === 'price_desc') {
        const amount = (item: Listing) => item.askingTerms ? comparableAskingAmount(item.askingTerms, period || null) :
          item.listingType === 'Buy' ? item.price : null;
        const left = amount(a), right = amount(b);
        if (left == null || right == null) return (left == null ? 1 : 0) - (right == null ? 1 : 0);
        if (a.listingType !== b.listingType) return a.listingType.localeCompare(b.listingType);
        return sortBy === 'price_asc' ? left - right : right - left;
      }
      if (sortBy === 'area_desc') return b.area - a.area;
      if (sortBy === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (sortBy === 'nearest' && origin) return (kmFrom(a) ?? 1e9) - (kmFrom(b) ?? 1e9);
      return 0;
    });
  }, [ALL_LISTINGS, remote, selectedCity, selectedCategory, selectedListingType, maxBudgetCr, minAreaAcres, selectedZone, verifiedOnly, sortBy, origin, radiusKm, matchOf, kmFrom, rentBudget, period]);
  const filteredListings = remote ? current?.listings ?? [] : demoListings;
  const nearbyLocalities = new Map<string, Point>();
  for (const plot of filteredListings) {
    if (plot.microMarket && plot.lat != null && plot.lng != null && !nearbyLocalities.has(plot.microMarket)) {
      nearbyLocalities.set(plot.microMarket, { lat: plot.lat, lng: plot.lng });
    }
  }
  const total = remote ? current?.total ?? 0 : demoListings.length;
  const page = current?.page ?? 1;
  const pageCount = current ? Math.ceil(total / current.pageSize) : 1;
  const usableAreaFilter = remote && selectedListingType !== 'Buy' && (selectedCategory === 'All' || selectedCategory === 'Warehousing') &&
    <label className="block text-xs font-bold text-graphite">Minimum usable area (sq ft)
      <input className="mt-1 block w-full rounded-sm border border-line p-2" type="number" min="0.01" step="0.01"
        value={minUsable} onChange={(event) => setMinUsable(event.target.value)} />
      <span className="mt-1 block font-normal text-stone">This filter excludes listings with unknown usable area.</span>
    </label>;
  const industrialFilters = remote && (selectedCategory === 'All' || selectedCategory === 'Industrial') &&
    <details className="space-y-2 rounded-sm border border-line p-3 text-xs">
      <summary className="cursor-pointer font-bold text-graphite">Industrial plot filters</summary>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={landFilters.landOnly === '1'}
          onChange={(event) => setLandFilters({ ...landFilters, landOnly: event.target.checked ? '1' : '' })} />
        Industrial plots only
      </label>
      {([['minPlotSqm', 'Minimum reported plot area (m²)'], ['minFrontage', 'Minimum frontage (m)'],
        ['minApproach', 'Minimum narrowest approach (m)']] as const).map(([key, label]) => (
        <label key={key} className="block font-semibold">{label}
          <input className="mt-1 block w-full rounded-sm border border-line p-2" type="number" min="0.01" step="any"
            value={landFilters[key]} onChange={(event) => setLandFilters({ ...landFilters, [key]: event.target.value })} />
        </label>
      ))}
      <label className="block font-semibold">Reported tenure
        <select value={landFilters.landTenure} onChange={(event) => setLandFilters({ ...landFilters, landTenure: event.target.value })}
          className="mt-1 block w-full rounded-sm border border-line p-2">
          <option value="">Any tenure</option><option>Freehold</option><option>Leasehold</option><option>Other</option>
        </select>
      </label>
      <p className="text-stone">An active measurement or tenure filter excludes unknown values.</p>
    </details>;

  // After a typed search has been parsed and filters applied, record the query and its result count.
  React.useEffect(() => {
    if (!pendingSearch.current || parsing || loading) return;
    track('search', pendingSearch.current, { results: total, chips: activeChips.length });
    pendingSearch.current = '';
  }, [total, activeChips, parsing, loading]);

  function filterFields(mobile: boolean) {
    return <>
      <label className="market-label">{mobile ? 'Region' : 'City'}
        <select className="market-field" value={selectedCity} onChange={(event) => setSelectedCity(event.target.value)}>
          <option value="All">All cities</option>
          {cityList.map((place) => <option key={place.slug} value={place.name}>{place.name}</option>)}
        </select>
      </label>
      <label className="market-label">Property type
        <select className="market-field" value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>
          <option>All</option><option value="Warehousing">Warehouses</option><option value="Industrial">Industrial land</option><option>Commercial</option><option>Residential</option>
        </select>
      </label>
      {mobile ? <label className="market-label">Transaction type
        <select className="market-field" value={selectedListingType} onChange={(event) => setSelectedListingType(event.target.value as ListingType | 'All')}>
          <option>All</option><option value="Buy">Sale</option><option>Rent</option><option>Lease</option>
        </select>
      </label> : <fieldset>
        <legend className="market-label mb-1">Transaction type</legend>
        <div className="grid grid-cols-4 gap-1">{(['All', 'Buy', 'Rent', 'Lease'] as const).map((type) =>
          <button key={type} type="button" aria-pressed={selectedListingType === type} className="market-secondary px-1 aria-pressed:border-trust aria-pressed:bg-sand"
            onClick={() => setSelectedListingType(type)}>{type === 'Buy' ? 'Sale' : type}</button>)}</div>
      </fieldset>}
      {selectedListingType === 'Rent' || selectedListingType === 'Lease' ? <>
        <label className="market-label">Maximum base rent (₹)
          <input className="market-field" type="number" min="1" value={rentBudget} onChange={(event) => setRentBudget(event.target.value)} />
        </label>
        <label className="market-label">Billing period
          <select className="market-field" value={period} onChange={(event) => setPeriod(event.target.value as BillingPeriod | '')}>
            <option value="">Choose period</option><option value="month">Per month</option><option value="year">Per year</option>
          </select>
        </label>
      </> : <label className="market-label">Maximum sale budget (₹ crore)
        <input className="market-field" type="number" min="0.01" step="0.01" value={maxBudgetCr || ''} onChange={(event) => setMaxBudgetCr(Number(event.target.value))} />
      </label>}
      <label className="market-label">Minimum advertised area (acres)
        <input className="market-field" type="number" min="0.01" step="0.01" value={minAreaAcres || ''} onChange={(event) => setMinAreaAcres(Number(event.target.value))} />
      </label>
      {usableAreaFilter}
      {industrialFilters}
      <label className="market-label">Zoning and master plan
        <select className="market-field" value={selectedZone} onChange={(event) => setSelectedZone(event.target.value)}>
          <option value="All">All zones</option>
          {['Industrial (Heavy/Chemical)', 'Industrial (Light/Engineering)', 'Warehousing & Logistics', 'Commercial IT/SEZ', 'Residential NA (R-Zone)'].map((zone) => <option key={zone}>{zone}</option>)}
        </select>
      </label>
      {remote && <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" className="size-4 accent-trust" checked={recentOnly} onChange={(event) => setRecentOnly(event.target.checked)} />
        <T k="search.recent-lister-confirmation">Recently confirmed by lister</T>
      </label>}
      {features.humanReview && <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" className="size-4 accent-trust" checked={verifiedOnly} onChange={(event) => setVerifiedOnly(event.target.checked)} /> Documents reviewed
      </label>}
    </>;
  }

  const removeLand = (key: keyof typeof landFilters) => () => setLandFilters({ ...landFilters, [key]: '' });
  const selectedChips: [string, string, () => void][] = [
    ['city', filters.city, () => setSelectedCity('All')],
    ['category', filters.category, () => setSelectedCategory('All')],
    ['type', filters.type ? listingTransactionLabel(selectedListingType) : '', () => setSelectedListingType('All')],
    ['purchase', filters.budgetCr ? 'Up to ₹' + filters.budgetCr + ' cr' : '', () => setMaxBudgetCr(0)],
    ['rent', filters.rentBudget ? 'Base rent up to ₹' + Number(filters.rentBudget).toLocaleString('en-IN') + (filters.period ? '/' + filters.period : '') : '', () => { setRentBudget(''); setPeriod(''); }],
    ['area', filters.minAcres ? filters.minAcres + '+ advertised acres' : '', () => setMinAreaAcres(0)],
    ['usable', filters.minUsable ? Number(filters.minUsable).toLocaleString('en-IN') + '+ usable sq ft' : '', () => setMinUsable('')],
    ['zone', filters.zone, () => setSelectedZone('All')],
    ['review', filters.verified ? 'Documents reviewed' : '', () => setVerifiedOnly(false)],
    ['recent', filters.recent ? 'Recently confirmed' : '', () => setRecentOnly(false)],
    ['land', filters.landOnly ? 'Industrial plots only' : '', removeLand('landOnly')],
    ['reported', filters.minPlotSqm ? filters.minPlotSqm + '+ m² plot area' : '', removeLand('minPlotSqm')],
    ['frontage', filters.minFrontage ? filters.minFrontage + '+ m frontage' : '', removeLand('minFrontage')],
    ['approach', filters.minApproach ? filters.minApproach + '+ m approach' : '', removeLand('minApproach')],
    ['tenure', filters.landTenure ?? '', removeLand('landTenure')],
  ];
  const visibleChips = selectedChips.filter(([, label]) => label);

  return <main id="search-page-root" className="min-h-screen bg-ivory pb-24 text-graphite">
    <div className="catalogue-heading border-b border-line bg-white">
      <div className="container-site grid gap-3 py-5 sm:py-6">
        <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-1">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight md:text-4xl">
              {selectedCategory === 'Warehousing' ? 'Warehouses' : selectedCategory === 'Industrial' ? 'Industrial land' :
                selectedCategory === 'All' ? 'Find property' : selectedCategory + ' properties'}
            </h1>
            <p className="mt-1 text-sm text-stone" aria-live="polite">{loading ? 'Searching listings…' : total.toLocaleString('en-IN') + (total === 1 ? ' matching listing' : ' matching listings')}</p>
          </div>
          <Link className="market-link" href="/match"><T k="match.search-entry">Property matching</T></Link>
        </div>
        <form onSubmit={handleSearchSubmit} className="flex max-w-2xl flex-wrap items-end gap-2">
          <label className="market-label min-w-36 flex-1"><span className="sr-only">Search in your own words</span>
            <input id="search-top-input" placeholder="Search locality or property" className="market-field mt-0" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} />
          </label>
          <button className="market-icon border border-line" type="submit" aria-label="Search" disabled={parsing}><Search size={19} aria-hidden="true" /></button>
          <button className="market-secondary lg:hidden" type="button" onClick={openFilters} disabled={!hydrated}><SlidersHorizontal size={16} aria-hidden="true" /> Filters</button>
        </form>
        {(visibleChips.length > 0 || activeChips.length > 0) && <div className="flex flex-wrap items-center gap-2" aria-label="Applied filters">
          {visibleChips.map(([key, label, remove]) => <button key={key} type="button" onClick={() => { remove(); setActiveChips([]); }}
            aria-label={'Remove filter ' + label} className="market-secondary min-h-9 px-2.5 font-medium">{label}<X size={14} aria-hidden="true" /></button>)}
          {!visibleChips.length && activeChips.map((chip) => <button key={chip} type="button" onClick={() => handleRemoveChip(chip)}
            className="market-secondary min-h-9 px-2.5 font-medium">{chip}<X size={14} aria-hidden="true" /></button>)}
          <button type="button" className="market-link min-h-9 px-1" onClick={handleResetFilters}>Reset filters</button>
        </div>}
      </div>
    </div>

    <div className="container-site grid items-start gap-6 pt-5 lg:grid-cols-[255px_minmax(0,1fr)]">
      <aside id="search-filter-sidebar" className="hidden rounded-md border border-line bg-white p-4 lg:block">
        <fieldset disabled={!hydrated} className="min-w-0 space-y-3" aria-labelledby="search-filters-heading">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
            <h2 id="search-filters-heading" className="font-display text-lg font-bold">Filters</h2><button type="button" onClick={handleResetFilters} className="market-link">Reset</button>
          </div>
          {filterFields(false)}
        </fieldset>
      </aside>

      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold sm:flex-none"><span className="sr-only sm:not-sr-only">Sort</span>
            <select id="search-sort-select" className="market-field mt-0" value={sortBy} disabled={!hydrated} onChange={(event) => setSortBy(event.target.value as SortBy)}>
              <option value="match">Relevance</option><option value="newest">Newest first</option><option value="price_asc">Price, low to high</option>
              <option value="price_desc">Price, high to low</option><option value="area_desc">Largest area</option>{origin && <option value="nearest">Nearest to you</option>}
            </select>
          </label>
          <div className="flex items-center rounded-sm border border-line bg-white" aria-label="Result view">
            {([['grid', 'Grid View', LayoutGrid], ['list', 'List View', ListFilter], ['map', 'Map View', MapPin]] as const).map(([key, title, Icon]) =>
              <button key={key} ref={key === 'list' ? listViewButton : undefined} type="button" title={title} aria-label={title} aria-pressed={viewMode === key} disabled={!hydrated} onClick={() => changeView(key)} className="market-icon">
                <Icon aria-hidden="true" size={18} />
              </button>)}
          </div>
        </div>
        <details className="mb-4"><summary className="min-h-9 cursor-pointer text-sm font-semibold text-stone">Search near a location</summary>
          <NearMe origin={origin} radius={radiusKm} onOrigin={changeOrigin} onRadius={setRadiusKm} />
        </details>
        <div className={viewMode === 'map' ? 'grid items-start gap-3 min-[1440px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]' : ''}>
        {viewMode === 'map' && <section aria-label="Approximate listing locations" className="min-w-0 rounded-md border border-line bg-white p-3">
          <p className="mb-3 text-sm text-stone">Locations are approximate. The map shows the part of the catalogue within this view.</p>
          {nearbyLocalities.size > 0 && <label className="market-label mb-3">Focus on a locality from these results
            <select className="market-field" value={nearbyLocalities.has(mapFocus?.label ?? '') ? mapFocus?.label : ''} onChange={event => {
              const label = event.target.value, point = nearbyLocalities.get(label);
              setMapFocus(point ? { ...point, label } : null);
            }}><option value="">Choose a locality</option>{Array.from(nearbyLocalities.keys()).map(locality => <option key={locality}>{locality}</option>)}</select>
          </label>}
          <ListingsMap listings={remote ? EMPTY_LISTINGS : filteredListings} origin={origin} onSelect={onSelectListing} viewMemory={mapMemory} focus={mapFocus}
            searchKey={remote ? JSON.stringify({ ...requestFilters, observationCycle }) : undefined} />
          <button type="button" className="market-link" onClick={() => { changeView('list'); requestAnimationFrame(() => listViewButton.current?.focus()); }}>Show matching listings as a list</button>
        </section>}
        <div className={viewMode === 'map' ? 'hidden min-w-0 min-[1440px]:block' : 'min-w-0'}>
        {loading ? <p role="status" className="market-alert">Searching listings…</p>
          : remote && current === null ? <div role="alert" className="market-alert">
            Could not load search results. <button type="button" className="market-link" onClick={observeAgain}>Try again</button>
          </div> : !filteredListings.length ? <div className="rounded-md border border-line bg-white p-7">
            <h2 className="market-heading">No matching parcels for current filters</h2>
            <p className="mt-2 text-stone">Clear a filter or use property matching to see which facts need confirmation.</p>
            <button className="market-secondary mt-3" type="button" onClick={handleResetFilters}>Reset all filters</button>
          </div> : <div className={viewMode === 'grid' ? 'grid gap-4 min-[680px]:grid-cols-2' : 'grid gap-3'}>
            {filteredListings.map((plot, index) => {
              const compared = comparedListings.some((item) => item.id === plot.id);
              const saved = savedIds.includes(plot.id);
              const km = kmFrom(plot);
              return <article key={plot.id} id={'search-card-' + plot.id} className={'corridor-card group relative isolate min-w-0 overflow-hidden rounded-md border border-line bg-white ' +
                (viewMode === 'list' ? 'sm:grid sm:grid-cols-[minmax(130px,1fr)_2.1fr]' : '')}>
                <ListingPhoto src={plot.realImageUrl} sizes={viewMode === 'list' ? '(min-width: 640px) 30vw, 100vw' : '(min-width: 680px) 38vw, 100vw'}
                  className={viewMode === 'list' ? 'aspect-[1.9] sm:aspect-auto sm:min-h-40' : 'aspect-[1.9]'}
                  eager={index === 0 || (viewMode === 'grid' && index === 1)} />
                <div className="min-w-0 p-3.5 sm:p-4">
                  <p className="flex items-start gap-1.5 text-sm text-stone"><MapPin aria-hidden="true" size={15} className="mt-0.5 shrink-0" />
                    <span>{[plot.city, plot.microMarket].filter(Boolean).join(' · ')}</span>
                  </p>
                  <h3 className="mt-1 font-display text-lg font-extrabold leading-tight"><Link href={'/listing/' + plot.slug} prefetch={false}
                    className="after:absolute after:inset-0 after:content-[''] group-hover:underline">{plot.title}</Link></h3>
                  <p className="mt-2 text-sm text-stone">{plot.industrialPlot ? 'Industrial plot' : plot.category} · {listingTransactionLabel(plot.listingType)}</p>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-sm font-medium"><span>{plot.areaDisplay}</span>
                    {plot.roadWidth && !plot.industrialPlot && <span>{plot.roadWidth}</span>}{km !== null && <span>About {formatKm(km)} away</span>}
                  </div>
                  <p className="mt-2 break-words font-tabular text-lg font-extrabold">{plot.priceDisplay}</p>
                  {plot.pricePerUnit && <p className="text-sm text-stone">{plot.pricePerUnit}</p>}
                  {plot.verification && <AvailabilityLabel value={plot.verification.availability} compact />}
                  {remote && (plot.industrialPlot || isWarehouseRental(plot.category, plot.listingType)) && <ListingDecisionPreview id={plot.id} plot={Boolean(plot.industrialPlot)} />}
                  {!plot.verification && (plot.verified || plot.aiScreened) && <p className="mt-1 text-sm text-moss">{plot.verified ? 'Documents reviewed' : 'Screening complete'}</p>}
                  <div className="relative z-10 mt-2 flex flex-wrap items-center gap-1 border-t border-line pt-1">
                    <button type="button" onClick={() => onToggleSave(plot.id)} aria-pressed={saved} aria-label={saved ? 'Remove ' + plot.title + ' from saved' : 'Save ' + plot.title} className="market-icon">
                      <Heart size={17} aria-hidden="true" fill={saved ? 'currentColor' : 'none'} />
                    </button>
                    <button type="button" className="market-secondary border-transparent px-2.5 aria-pressed:bg-sand" aria-pressed={compared} disabled={!compared && comparedListings.length === 3} onClick={() => onToggleCompare(plot)}>Compare</button>
                    <a href={mapsHref(plot)} target="_blank" rel="noreferrer" className="market-icon" aria-label={'View ' + plot.title + ' on the map'}>
                      <MapIcon size={16} aria-hidden="true" />
                    </a>
                    <button type="button" className="market-link ml-auto px-1" onClick={() => onUnlockContact(plot)}>Contact details</button>
                  </div>
                </div>
              </article>;
            })}
          </div>}
        {pageCount > 1 && <nav aria-label="Search results pages" className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
          {page > 1 && (origin
            ? <button className="market-secondary" onClick={() => setNearPage({ key: requestKey, page: page - 1 })}>Previous page</button>
            : <Link prefetch={false} href={pageHref(page - 1)} className="market-secondary">Previous page</Link>)}
          <span>Page {page} of {pageCount}</span>
          {page < pageCount && (origin
            ? <button className="market-secondary" onClick={() => setNearPage({ key: requestKey, page: page + 1 })}>Next page</button>
            : <Link prefetch={false} href={pageHref(page + 1)} className="market-secondary">Next page</Link>)}
        </nav>}
        </div>
        </div>
      </div>
    </div>

    {filterSheet && <MarketDialog title="Filter listings" onDismiss={dismissFilters}
      className="fixed inset-y-0 right-0 left-auto my-0 mr-0 h-dvh max-h-dvh w-full max-w-sm overflow-y-auto rounded-none p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-line pb-2">
        <h2 className="market-heading">Filters</h2>
        <button type="button" className="market-icon" aria-label="Close filters" onClick={dismissFilters}><X size={20} aria-hidden="true" /></button>
      </div>
      <div className="space-y-4">{filterFields(true)}</div>
      <div className="sticky bottom-0 mt-4 grid grid-cols-[auto_1fr] gap-2 border-t border-line bg-white py-3">
        <button type="button" className="market-secondary" onClick={dismissFilters}>Cancel</button>
        <button type="button" className="market-primary" onClick={() => setFilterSheet(undefined)}>Apply Filters</button>
      </div>
    </MarketDialog>}
  </main>;
};

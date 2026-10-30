'use client';
import { T, Show } from '../content';
import Link from 'next/link';
import Image from 'next/image';
import { motion, useReducedMotion } from 'framer-motion';
import React, { useState } from 'react';
import { Listing, CityInfo, ScreenId } from '../types';
import { useData } from '../data/DataProvider';
import { AbstractPlotVisual } from '../components/AbstractPlotVisual';
import { Reveal } from '../components/Reveal';
import { IndiaMap, type MapCity } from '../components/IndiaMap';
import { mapsHref } from '@/lib/geo';
import { formatINR } from '@/lib/format';

/** Pin position on the India map image, as left%/top% (not real lat/lng — see IndiaMap.tsx). Ghaziabad,
 * Noida and New Delhi sit a few km apart in reality, which renders as one tight NCR cluster at this scale. */
const CITY_COORDS: Record<string, { leftPct: number; topPct: number }> = {
  Ghaziabad: { leftPct: 31.9, topPct: 32.6 },
  Noida: { leftPct: 31.5, topPct: 33.1 },
  'New Delhi': { leftPct: 30.6, topPct: 32.9 },
};

/**
 * Cities we plan to expand to but don't serve yet — shown on the map and city list as honest
 * "Coming soon" pins (no listing count, not clickable into search) so the map reads as a national
 * platform in progress rather than only 3 dots, without implying live inventory that doesn't exist.
 */
const COMING_SOON_CITIES: { name: string; state: string; leftPct: number; topPct: number }[] = [
  { name: 'Sonipat', state: 'Haryana', leftPct: 30.3, topPct: 31.9 },
  { name: 'Lucknow', state: 'Uttar Pradesh', leftPct: 42.9, topPct: 37.4 },
  { name: 'Ahmedabad', state: 'Gujarat', leftPct: 16.1, topPct: 47.2 },
  { name: 'Bengaluru', state: 'Karnataka', leftPct: 32.2, topPct: 72.9 },
  { name: 'Bhubaneswar', state: 'Odisha', leftPct: 58.5, topPct: 54.2 },
  { name: 'Chandigarh', state: 'Chandigarh', leftPct: 29.6, topPct: 27.5 },
  { name: 'Hyderabad', state: 'Telangana', leftPct: 35.0, topPct: 61.6 },
];
import {
  Sparkles,
  Search,
  ShieldCheck,
  ArrowRight,
  MapPin,
  Factory,
  Building,
  Home,
  Warehouse,
  CheckCircle2,
  TrendingUp,
  Compass,
  ArrowUpRight,
  SlidersHorizontal,
  ChevronRight,
  FileCheck2,
  Lock,
  Heart,
  Map as MapIcon
} from 'lucide-react';

interface HomeScreenProps {
  onNavigate: (screen: ScreenId, slug?: string) => void;
  onSearchQuerySubmit: (query: string, filterType?: 'Buy' | 'Lease' | 'Rent') => void;
  onSelectListing: (slug: string) => void;
  savedIds: string[];
  onToggleSave: (id: string) => void;
  onAddToCompare: (listing: Listing) => void;
  comparedIds: string[];
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNavigate,
  onSearchQuerySubmit,
  onSelectListing,
  savedIds,
  onToggleSave,
  onAddToCompare,
  comparedIds,
}) => {
  const { listings, cities, blog, stats, categoryCounts, features } = useData();
  const [activeTab, setActiveTab] = useState<'Buy' | 'Lease' | 'Rent'>('Buy');
  const [naturalQuery, setNaturalQuery] = useState('');
  const [hoveredContactId, setHoveredContactId] = useState<string | null>(null);

  // Prime micro-markets: computed from live listings, not hard-coded, so they always match real inventory.
  const primeDistricts = React.useMemo(() => {
    const byHub = new Map<string, { city: string; count: number }>();
    for (const l of listings) {
      if (!l.microMarket) continue;
      const cur = byHub.get(l.microMarket);
      if (cur) cur.count += 1; else byHub.set(l.microMarket, { city: l.city, count: 1 });
    }
    return [...byHub.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [listings]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchQuerySubmit(naturalQuery || '3 acre industrial land near Ghaziabad under 5Cr', activeTab);
  };

  const mapCities: MapCity[] = cities.reduce<MapCity[]>((acc, c) => {
    const coord = CITY_COORDS[c.name];
    if (coord) acc.push({ slug: c.name.toLowerCase().replace(/\s+/g, '-'), name: c.name, state: c.state, leftPct: coord.leftPct, topPct: coord.topPct, plotCount: c.plotCount });
    return acc;
  }, []);
  const comingSoonMapCities: MapCity[] = COMING_SOON_CITIES.map((c) => ({
    slug: c.name.toLowerCase().replace(/\s+/g, '-'), name: c.name, state: c.state, leftPct: c.leftPct, topPct: c.topPct, plotCount: 0, comingSoon: true,
  }));

  const verifiedCount = React.useMemo(() => listings.filter((l) => l.verified || l.aiScreened).length, [listings]);
  const avgPrice = React.useMemo(() => {
    const priced = listings.filter((l) => l.price > 0);
    if (!priced.length) return '—';
    return formatINR(Math.round(priced.reduce((sum, l) => sum + l.price, 0) / priced.length));
  }, [listings]);

  // Emil Kowalski animation variants — ease-out for entering, stagger children
  const reduceMotion = useReducedMotion();
  const EASE_OUT = [0.22, 1, 0.36, 1] as [number, number, number, number];
  const heroContainer = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.07, delayChildren: 0.05 } },
  };
  const heroItem = reduceMotion
    ? { hidden: { opacity: 0 }, show: { opacity: 1, transition: { duration: 0.3 } } }
    : { hidden: { opacity: 0, y: 14, scale: 0.98 }, show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.55, ease: EASE_OUT } } };
  const cardStagger = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.07 } },
  };
  const cardItem = reduceMotion
    ? { hidden: { opacity: 0 }, show: { opacity: 1, transition: { duration: 0.3 } } }
    : { hidden: { opacity: 0, y: 18, scale: 0.97 }, show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.5, ease: EASE_OUT } } };

  const sampleSearchPrompts = [
    '3 acre industrial land near Ghaziabad under 5Cr',
    'Warehousing land near Narela or Bawana with truck access',
    'Industrial plot in Greater Noida near Ecotech under 10Cr',
    'Commercial parcel on the Noida Expressway'
  ];

  return (
    <div id="homepage-root" className="min-h-screen bg-ivory text-graphite">
      
      {/* 1. HERO SECTION — full-bleed aerial photo, Ken Burns entrance, dark gradient */}
      <section className="relative w-full min-h-[90svh] flex items-end overflow-hidden">
        {/* Background photo with Ken Burns scale — decorative, off-axis timing */}
        <motion.div
          initial={{ scale: 1.06, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{
            scale: { duration: 8, ease: [0.23, 1, 0.32, 1] },
            opacity: { duration: 1.0 },
          }}
          className="absolute inset-0"
          aria-hidden="true"
        >
          <Image
            src="/listings/plotted-aerial.jpg"
            alt="Aerial view of plotted land development in the NCR region"
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
        </motion.div>

        {/* Gradient overlay — heavy at bottom for text legibility, thins toward the top */}
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to top, rgba(7,29,51,0.93) 0%, rgba(7,29,51,0.62) 42%, rgba(7,29,51,0.20) 100%)' }}
          aria-hidden="true"
        />

        {/* Gradient bleed at bottom — smoothly pulls dark hero into the ivory page below */}
        <div className="absolute bottom-0 left-0 right-0 h-24 pointer-events-none z-10" style={{ background: 'linear-gradient(to bottom, transparent, var(--c-ivory))' }} aria-hidden="true" />

        {/* Content — anchored to bottom of the viewport-height section */}
        <div className="relative z-10 w-full container-site py-20 lg:py-28">
          <motion.div variants={heroContainer} initial="hidden" animate="show" className="max-w-3xl">

            {/* Headline — no eyebrow (craft floor ban) */}
            <motion.h1
              variants={heroItem}
              className="font-serif-headline font-extrabold text-ivory leading-[1.05]"
              style={{ fontSize: 'clamp(2.4rem, 5.5vw, 4.8rem)' }}
            >
              <T k="home.hero-title">Find Industrial &amp; Commercial Land in Ghaziabad, Noida and New Delhi.</T>
            </motion.h1>

            <motion.p variants={heroItem} className="mt-5 text-lg text-ivory/65 leading-relaxed max-w-xl">
              <T k="home.hero-subtitle">Buy, lease or sell industrial, commercial and residential land in Ghaziabad, Noida and New Delhi. Describe what you need in plain language and we show matching listings.</T>
            </motion.p>

            {/* AI Search Box — clean white card over the photo */}
            <motion.div variants={heroItem} className="mt-10 bg-white rounded-md shadow-2xl p-2 sm:p-2.5 max-w-2xl">
              {/* Quick-Filter Tabs */}
              <div className="flex items-center gap-1 mb-2 border-b border-line pb-2">
                {(['Buy', 'Lease', 'Rent'] as const).map((tab) => (
                  <button
                    key={tab}
                    id={`hero-tab-${tab.toLowerCase()}`}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className="relative px-4 py-1.5 rounded-sm text-xs font-semibold font-tabular uppercase tracking-wider cursor-pointer transition-colors"
                    style={{ color: activeTab === tab ? 'var(--c-ivory)' : undefined }}
                  >
                    {activeTab === tab && (
                      <motion.span
                        layoutId="tab-indicator"
                        className="absolute inset-0 rounded-sm paint-graphite"
                        style={{ zIndex: -1 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      />
                    )}
                    <span className={activeTab === tab ? 'text-ivory relative z-10' : 'text-stone hover:text-graphite relative z-10'}>
                      {tab} Land
                    </span>
                  </button>
                ))}
                <span className="ml-auto text-[11px] text-stone font-tabular hidden sm:inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-signal fill-signal" />
                  <T k="home.natural-language-parser-active">Natural-Language Parser Active</T>
                </span>
              </div>

              <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1 flex items-center">
                  <Search className="absolute left-3 w-4 h-4 text-stone" />
                  <input
                    id="hero-natural-search-input"
                    type="text"
                    value={naturalQuery}
                    onChange={(e) => setNaturalQuery(e.target.value)}
                    placeholder="Describe what you need — e.g. '3 acre industrial land near Ghaziabad under 5Cr'"
                    className="w-full bg-white text-sm text-graphite placeholder-stone/75 pl-9 pr-3 py-3 rounded-sm border border-line focus:outline-none focus:border-graphite"
                  />
                </div>
                <motion.button
                  id="hero-search-submit-btn"
                  type="submit"
                  whileTap={{ scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  className="paint-clay text-white font-bold text-xs uppercase tracking-wider px-6 py-3 rounded-sm cursor-pointer flex items-center justify-center gap-2 shrink-0 shadow-sm"
                >
                  <Sparkles className="w-4 h-4 text-white" />
                  <span>Parse with AI</span>
                </motion.button>
              </form>

              <div className="mt-2.5 flex items-center gap-1.5 flex-wrap text-[11px] text-stone">
                <span className="font-semibold text-graphite">Try prompts:</span>
                {sampleSearchPrompts.slice(0, 2).map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setNaturalQuery(prompt);
                      onSearchQuerySubmit(prompt, activeTab);
                    }}
                    className="bg-sand hover:bg-line text-graphite px-2 py-0.5 rounded-[3px] transition-colors cursor-pointer border border-line truncate max-w-[280px]"
                  >
                    "{prompt}"
                  </button>
                ))}
              </div>
            </motion.div>

            {/* Stats — inline below the search card, ivory on dark */}
            <motion.div variants={heroItem} className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1.5 font-tabular text-sm text-ivory/50">
              <span><span className="text-ivory font-semibold">{stats.plots}</span>{' '}{features.humanReview ? 'verified plots' : 'listings'}</span>
              <span className="opacity-40">·</span>
              <span><span className="text-ivory font-semibold">{stats.cities}</span> cities</span>
              <span className="opacity-40">·</span>
              <span><span className="text-ivory font-semibold">{stats.deals}</span> deals closed</span>
            </motion.div>

          </motion.div>
        </div>
      </section>

      {/* 1b. PRIME DISTRICTS (Micro-market tiles computed from live inventory — jump straight to an area) */}
      {primeDistricts.length > 0 && (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <Reveal>
          <div className="mb-6">
            <h2 className="font-serif-headline text-2xl sm:text-3xl font-bold text-graphite">
              <T k="home.prime-districts-title">Prime Micro-Markets</T>
            </h2>
            <p className="mt-2 text-sm text-stone">
              <T k="home.prime-districts-subtitle">The corridors buyers search for most, right now.</T>
            </p>
          </div>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {primeDistricts.map((d) => (
              <button
                key={d.name}
                type="button"
                onClick={() => onSearchQuerySubmit(d.name, 'Buy')}
                className="text-left bg-white rounded-xl border border-line/60 p-4 hover:border-clay/50 hover:shadow-[0_4px_20px_rgba(255,133,11,0.12)] transition-all cursor-pointer group"
              >
                <span className="text-[11px] text-stone font-semibold uppercase tracking-wide font-tabular">{d.city}</span>
                <div className="mt-1 font-serif-headline text-base font-bold text-graphite group-hover:text-clay transition-colors truncate">{d.name}</div>
                <div className="mt-1 text-xs text-stone font-tabular">{d.count} {d.count === 1 ? 'listing' : 'listings'}</div>
              </button>
            ))}
          </div>
        </Reveal>
      </section>
      )}

      {/* 2. THIN TRUST DIVIDER — minimal, carries screening note without interrupting flow */}
      <div id="live-stats-ticker" className="w-full border-b border-line bg-white py-2.5 font-tabular">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 text-[11px] text-stone tracking-wide">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full paint-signal animate-pulse" />
            <span className="text-graphite font-semibold"><T k="home.ticker-note">New listings are screened before they go live</T></span>
          </div>
          <span className="hidden md:block text-stone/70">Contact details unlock after sign-in</span>
        </div>
      </div>

      {/* 3. CATEGORY CARDS (Industrial / Commercial / Residential / Warehousing) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8">
          <div>
            <h2 className="font-serif-headline text-3xl font-bold text-graphite">
              <T k="home.explore-by-land-classification">Land Classifications</T>
            </h2>
          </div>
          <button
            onClick={() => onNavigate('search')}
            className="mt-2 sm:mt-0 text-xs font-semibold text-graphite hover:text-clay flex items-center gap-1 cursor-pointer"
          >
            <span>View All Classifications</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <motion.div
          variants={cardStagger}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: '-60px' }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          {/* Industrial Card — real photo bg */}
          <motion.div
            variants={cardItem}
            id="cat-card-industrial"
            onClick={() => onSearchQuerySubmit('industrial', 'Buy')}
            whileHover={{ y: -6 }}
            whileTap={{ scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 350, damping: 22 }}
            className="group relative rounded-xl overflow-hidden cursor-pointer h-64 sm:h-72"
          >
            <Image src="/listings/industrial-2.jpg" alt="Industrial land" fill sizes="(max-width:640px) 100vw,25vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
            <div className="absolute inset-0 transition-all duration-300" style={{ background: 'linear-gradient(to top, rgba(7,29,51,0.88) 0%, rgba(7,29,51,0.35) 60%, rgba(7,29,51,0.10) 100%)' }} />
            <div className="absolute inset-0 p-5 flex flex-col justify-end">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-md bg-white/15 flex items-center justify-center">
                  <Factory className="w-4 h-4 text-white" />
                </div>
                <span className="text-[11px] font-bold font-tabular text-white/50 uppercase tracking-wider">{categoryCounts.Industrial ?? 0} listings</span>
              </div>
              <h3 className="font-serif-headline text-xl font-bold text-white">Industrial Land</h3>
              <p className="mt-1 text-xs text-white/60 leading-relaxed"><T k="home.cat-industrial">Industrial plots with power, road access and full zoning details.</T></p>
              <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-white/70 group-hover:text-white transition-colors">
                <span>Explore</span><ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </motion.div>

          {/* Warehousing Card — real photo bg */}
          <motion.div
            variants={cardItem}
            id="cat-card-warehousing"
            onClick={() => onSearchQuerySubmit('warehousing', 'Lease')}
            whileHover={{ y: -6 }}
            whileTap={{ scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 350, damping: 22 }}
            className="group relative rounded-xl overflow-hidden cursor-pointer h-64 sm:h-72"
          >
            <Image src="/listings/warehouse-1.jpg" alt="Warehousing land" fill sizes="(max-width:640px) 100vw,25vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
            <div className="absolute inset-0 transition-all duration-300" style={{ background: 'linear-gradient(to top, rgba(16,61,99,0.90) 0%, rgba(16,61,99,0.38) 60%, rgba(16,61,99,0.10) 100%)' }} />
            <div className="absolute inset-0 p-5 flex flex-col justify-end">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-md bg-white/15 flex items-center justify-center">
                  <Warehouse className="w-4 h-4 text-white" />
                </div>
                <span className="text-[11px] font-bold font-tabular text-white/50 uppercase tracking-wider">{categoryCounts.Warehousing ?? 0} listings</span>
              </div>
              <h3 className="font-serif-headline text-xl font-bold text-white">Warehousing & 3PL</h3>
              <p className="mt-1 text-xs text-white/60 leading-relaxed"><T k="home.cat-warehousing">Logistics land near highways and freight corridors.</T></p>
              <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-white/70 group-hover:text-white transition-colors">
                <span>Explore</span><ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </motion.div>

          {/* Commercial Card — real photo bg */}
          <motion.div
            variants={cardItem}
            id="cat-card-commercial"
            onClick={() => onSearchQuerySubmit('commercial', 'Buy')}
            whileHover={{ y: -6 }}
            whileTap={{ scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 350, damping: 22 }}
            className="group relative rounded-xl overflow-hidden cursor-pointer h-64 sm:h-72"
          >
            <Image src="/listings/industrial-3.jpg" alt="Commercial land" fill sizes="(max-width:640px) 100vw,25vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
            <div className="absolute inset-0 transition-all duration-300" style={{ background: 'linear-gradient(to top, rgba(230,109,0,0.85) 0%, rgba(230,109,0,0.30) 55%, rgba(230,109,0,0.08) 100%)' }} />
            <div className="absolute inset-0 p-5 flex flex-col justify-end">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-md bg-white/15 flex items-center justify-center">
                  <Building className="w-4 h-4 text-white" />
                </div>
                <span className="text-[11px] font-bold font-tabular text-white/50 uppercase tracking-wider">{categoryCounts.Commercial ?? 0} listings</span>
              </div>
              <h3 className="font-serif-headline text-xl font-bold text-white">Commercial IT/SEZ</h3>
              <p className="mt-1 text-xs text-white/60 leading-relaxed"><T k="home.cat-commercial">Commercial and mixed-use land for offices, retail and campuses.</T></p>
              <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-white/70 group-hover:text-white transition-colors">
                <span>Explore</span><ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </motion.div>

          {/* Residential Card — real photo bg */}
          <motion.div
            variants={cardItem}
            id="cat-card-residential"
            onClick={() => onSearchQuerySubmit('residential', 'Buy')}
            whileHover={{ y: -6 }}
            whileTap={{ scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 350, damping: 22 }}
            className="group relative rounded-xl overflow-hidden cursor-pointer h-64 sm:h-72"
          >
            <Image src="/listings/greenwood-estate.jpg" alt="Residential plotted development" fill sizes="(max-width:640px) 100vw,25vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
            <div className="absolute inset-0 transition-all duration-300" style={{ background: 'linear-gradient(to top, rgba(61,90,64,0.90) 0%, rgba(61,90,64,0.38) 60%, rgba(61,90,64,0.10) 100%)' }} />
            <div className="absolute inset-0 p-5 flex flex-col justify-end">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-md bg-white/15 flex items-center justify-center">
                  <Home className="w-4 h-4 text-white" />
                </div>
                <span className="text-[11px] font-bold font-tabular text-white/50 uppercase tracking-wider">{categoryCounts.Residential ?? 0} listings</span>
              </div>
              <h3 className="font-serif-headline text-xl font-bold text-white">Residential NA</h3>
              <p className="mt-1 text-xs text-white/60 leading-relaxed"><T k="home.cat-residential">Residential plots and plotted developments in growth corridors.</T></p>
              <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-white/70 group-hover:text-white transition-colors">
                <span>Explore</span><ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </motion.div>
        </motion.div>
      </section>

      {/* 4. FEATURED / SIGNATURE LISTINGS (Grid with AI Match Score, Verified Badge & Abstract Plot Visual) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Reveal>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8">
          <div>
            <h2 className="font-serif-headline text-3xl font-bold text-graphite flex items-center gap-2">
              <span className="w-2 h-2 rounded-full paint-signal shrink-0" />
              <T k="home.featured-title">Featured Land Listings</T>
            </h2>
          </div>
          <button
            id="featured-view-all-btn"
            onClick={() => onNavigate('search')}
            className="mt-2 sm:mt-0 inline-flex items-center gap-2 paint-graphite hover:paint-clay text-ivory text-xs font-semibold px-4 py-2 rounded-sm transition-colors cursor-pointer font-tabular"
          >
            <span>View All {stats.plots} Listings</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        </Reveal>

        {/* 3-Column Listing Grid */}
        <motion.div
          variants={cardStagger}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: '-60px' }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {listings.slice(0, 3).map((plot) => {
            const isCompared = comparedIds.includes(plot.id);
            const isSaved = savedIds.includes(plot.id);
            return (
              <motion.div
                key={plot.id}
                variants={cardItem}
                id={`featured-card-${plot.id}`}
                whileHover={{ y: -6 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className="group bg-white rounded-2xl border border-line/60 hover:border-graphite/30 overflow-hidden flex flex-col cursor-pointer shadow-[0_2px_12px_rgba(7,29,51,0.07)] hover:shadow-[0_12px_40px_rgba(7,29,51,0.14)]"
                style={{ transition: 'box-shadow 0.3s cubic-bezier(0.23,1,0.32,1), border-color 0.2s' }}
                onClick={() => onSelectListing(plot.slug)}
              >
                {/* Visual Thumbnail: Real Drone Photo or Abstract 3D Geometric Plot Model */}
                <div className="relative">
                  <AbstractPlotVisual
                    variant="card"
                    geometryType={plot.plotGeometryType}
                    areaDisplay={plot.areaDisplay}
                    roadWidth={plot.roadWidth}
                    aiScore={plot.aiMatchScore}
                    realImageUrl={plot.realImageUrl}
                    category={plot.category}
                  />

                  {/* Verified Badge */}
                  {(plot.verified || plot.aiScreened) && (
                    <div className={`absolute ${plot.realImageUrl ? 'top-9 left-3' : 'top-3 left-3'} z-10 paint-moss text-ivory text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1.5 font-tabular shadow-md`}>
                      <ShieldCheck className="w-3 h-3 text-signal" />
                      <span>{plot.verified ? 'DOCS VERIFIED' : 'AI-SCREENED'}</span>
                    </div>
                  )}

                  {/* Category Pill */}
                  <div className="absolute bottom-8 right-3 z-10 bg-graphite/90 backdrop-blur-sm text-ivory text-[11px] font-medium px-2.5 py-1 rounded-full font-tabular shadow-sm">
                    {plot.zoneType}
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    {/* Location & Micro-Market */}
                    <div className="flex items-center gap-1 text-xs text-stone font-tabular mb-1.5">
                      <MapPin className="w-3.5 h-3.5 text-clay shrink-0" />
                      <span className="font-semibold text-graphite">{plot.city}</span>
                      <span>•</span>
                      <span className="truncate">{plot.microMarket}</span>
                    </div>

                    {/* Listing Title */}
                    <h3 className="font-serif-headline text-lg font-bold text-graphite group-hover:text-clay transition-colors leading-snug line-clamp-2">
                      {plot.title}
                    </h3>

                    {/* Area & Road Frontage Grid */}
                    <div className="mt-3 grid grid-cols-2 gap-2 pt-3 border-t border-line text-xs font-tabular">
                      <div>
                        <span className="text-stone block text-[11px] uppercase">Plot Area</span>
                        <span className="font-bold text-graphite">{plot.areaDisplay}</span>
                      </div>
                      <div>
                        <span className="text-stone block text-[11px] uppercase">Road Frontage</span>
                        <span className="font-semibold text-graphite truncate block">{plot.frontage}</span>
                      </div>
                    </div>
                  </div>

                  {/* Price & Actions Strip */}
                  <div className="pt-3 border-t border-line flex items-end justify-between">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-stone block font-tabular">
                        {plot.listingType === 'Lease' ? 'Lease Rental' : 'Total Acquisition'}
                      </span>
                      <div className="text-xl font-extrabold text-graphite font-tabular leading-tight">
                        {plot.priceDisplay}
                      </div>
                      <div className="text-[11px] text-stone font-tabular">
                        {plot.pricePerUnit}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <a
                        href={mapsHref(plot)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`View ${plot.title} on the map`}
                        title="View on map"
                        className="grid h-8 w-8 place-items-center rounded-sm border border-line bg-ivory text-graphite transition-colors hover:border-graphite"
                      >
                        <MapIcon className="h-4 w-4" />
                      </a>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSave(plot.id);
                        }}
                        aria-label={isSaved ? `Remove ${plot.title} from saved` : `Save ${plot.title}`}
                        aria-pressed={isSaved}
                        title={isSaved ? 'Saved' : 'Save'}
                        className={`grid h-8 w-8 place-items-center rounded-sm border transition-colors cursor-pointer ${
                          isSaved ? 'paint-clay border-clay text-ivory' : 'bg-ivory text-graphite border-line hover:border-graphite'
                        }`}
                      >
                        <Heart className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddToCompare(plot);
                        }}
                        className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-sm border transition-colors cursor-pointer ${
                          isCompared
                            ? 'paint-graphite text-signal border-graphite'
                            : 'bg-ivory text-graphite border-line hover:border-graphite'
                        }`}
                      >
                        {isCompared ? '✓ Compared' : '+ Compare'}
                      </button>
                    </div>
                  </div>

                  {/* Masked Contact preview on card hover */}
                  <div 
                    className="pt-2 border-t border-dashed border-line flex items-center justify-between text-[11px] text-stone"
                    onMouseEnter={() => setHoveredContactId(plot.id)}
                    onMouseLeave={() => setHoveredContactId(null)}
                  >
                    <div className="flex items-center gap-1.5">
                      <Lock className="w-3 h-3 text-clay" />
                      <span className="font-tabular font-medium text-graphite">
                        {plot.ownerMaskedName}
                      </span>
                      <span>•</span>
                      <span className="font-tabular">{plot.ownerMaskedPhone}</span>
                    </div>
                    <span className="text-[11px] text-clay font-semibold underline">
                      <T k="home.unlock-details">Unlock Details</T>
                    </span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </section>

      {/* 5a. INTERACTIVE MAP — hover a pin for its listing count, click to jump into that city's search.
          Coming-soon cities are shown honestly as dimmer, non-clickable pins/cards (no fake listing counts)
          so the map reads as a national platform in progress rather than just 3 dots. */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <Reveal className="order-2 lg:order-1">
            <IndiaMap cities={[...mapCities, ...comingSoonMapCities]} onSelectCity={(c) => onSearchQuerySubmit(c.name, 'Buy')} />
          </Reveal>
          <Reveal delay={0.1} className="order-1 lg:order-2">
            <h2 className="font-serif-headline text-3xl font-bold text-graphite">
              <T k="home.top-destinations-title">Our launch markets, and where we're headed next</T>
            </h2>
            <p className="mt-2 text-sm text-stone max-w-md">
              <T k="home.top-destinations-subtitle">Hover a pin to see live listing counts, or jump straight to a city below.</T>
            </p>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {cities.map((city) => (
                <button
                  key={city.name}
                  onClick={() => onSearchQuerySubmit(city.name, 'Buy')}
                  className="flex items-center justify-between rounded-xl border border-line/60 bg-white p-4 text-left hover:border-graphite/30 hover:shadow-[0_4px_20px_rgba(7,29,51,0.10)] transition-all cursor-pointer group"
                >
                  <div>
                    <div className="font-serif-headline font-bold text-graphite group-hover:text-clay transition-colors">{city.name}</div>
                    <div className="text-xs text-stone mt-0.5">{city.plotCount} {city.plotCount === 1 ? 'listing' : 'listings'}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-clay shrink-0" />
                </button>
              ))}
              {COMING_SOON_CITIES.map((city) => (
                <div
                  key={city.name}
                  className="flex items-center justify-between rounded-md border border-dashed border-line bg-sand/50 p-4 text-left opacity-80"
                >
                  <div>
                    <div className="font-serif-headline font-bold text-stone">{city.name}</div>
                    <div className="text-xs text-stone mt-0.5">Coming soon</div>
                  </div>
                </div>
              ))}
            </div>
            <Link href="/city" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-clay hover:underline">
              <T k="home.browse-all-cities">Browse all cities</T> <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* 5b. EXPLORE BY CITY (detailed cards: avg price, popular hubs) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="mb-8">
          <h2 className="font-serif-headline text-3xl font-bold text-graphite">
            <T k="home.cities-title">Launch Cities</T>
          </h2>
          <p className="mt-2 text-sm text-stone">
            <T k="home.cities-subtitle">Land listings across Ghaziabad, Noida and New Delhi.</T>
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {cities.map((city) => (
            <button
              type="button"
              key={city.name}
              onClick={() => onSearchQuerySubmit(city.name, 'Buy')}
              className="w-full text-left bg-white rounded-2xl border border-line/60 p-4 hover:border-graphite/30 transition-all duration-200 cursor-pointer group shadow-[0_2px_10px_rgba(7,29,51,0.06)] hover:shadow-[0_8px_30px_rgba(7,29,51,0.12)] hover:-translate-y-1 active:scale-[0.98]"
              style={{ transitionTimingFunction: 'cubic-bezier(0.23,1,0.32,1)' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-clay font-semibold uppercase font-tabular">
                  {city.state}
                </span>
                <span className="text-xs font-bold text-graphite bg-sand px-2 py-0.5 rounded-[3px] font-tabular">
                  {city.plotCount} Plots
                </span>
              </div>
              <h3 className="font-serif-headline text-xl font-bold text-graphite mt-2 group-hover:text-clay transition-colors">
                {city.name}
              </h3>
              <div className="mt-2 text-xs text-stone font-tabular">
                Avg: <strong className="text-graphite">{city.avgPricePerAcre}</strong> / Acre
              </div>
              <div className="mt-3 pt-2 border-t border-line text-[11px] text-stone truncate">
                Hubs: {city.popularHubs.slice(0, 2).join(', ')}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 6. HOW IT WORKS — editorial stepped layout, not a grid of identical boxes */}
      <section className="relative overflow-hidden paint-graphite text-ivory py-20 border-y border-ink-4">
        {/* Topographic SVG overlay — subtle land-survey texture */}
        <svg className="absolute inset-0 w-full h-full opacity-[0.04] pointer-events-none" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="topo-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M0 20 Q10 10 20 20 Q30 30 40 20" fill="none" stroke="var(--c-ivory)" strokeWidth="0.6"/>
              <path d="M0 10 Q10 0 20 10 Q30 20 40 10" fill="none" stroke="var(--c-ivory)" strokeWidth="0.4"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#topo-grid)"/>
        </svg>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Section header — left-aligned editorial */}
          <Reveal className="max-w-2xl mb-16">
            <h2 className="font-serif-headline text-3xl sm:text-4xl font-bold text-ivory leading-[1.08]">
              <T k="home.how-plotss-accelerates-land-acquisition">How PLOTSS Accelerates Land Acquisition</T>
            </h2>
            <p className="mt-3 text-sm text-ivory/55 leading-relaxed max-w-lg">
              <T k="home.how-subtitle">One place to search, shortlist and reach owners directly. New listings are screened before they go live.</T>
            </p>
          </Reveal>

          {/* Steps — editorial varying-size layout */}
          <motion.div
            variants={cardStagger}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: '-60px' }}
            className="space-y-0"
          >
            {/* Step 1 — largest, feature step with embedded AI example */}
            <motion.div variants={cardItem} className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-0 border-t border-white/10 py-10 lg:py-12 group">
              <div className="flex items-start gap-5 lg:pr-16">
                <span className="font-tabular font-extrabold text-[5rem] leading-none text-white/8 select-none shrink-0 -mt-2">01</span>
                <div className="pt-1">
                  <h3 className="font-serif-headline text-2xl font-bold text-ivory leading-tight">
                    <T k="home.natural-language-search">Natural-Language Search</T>
                  </h3>
                  <p className="mt-3 text-sm text-ivory/55 leading-relaxed max-w-xs">
                    <T k="home.query-by-required-acreage-power-substation">Query by required acreage, power substation load, road frontage or target budget — in plain language.</T>
                  </p>
                </div>
              </div>
              {/* Embedded AI search example */}
              <div className="mt-6 lg:mt-0 flex items-center">
                <div className="w-full max-w-lg bg-white/6 border border-white/12 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <Sparkles className="w-3.5 h-3.5 text-signal fill-signal shrink-0" />
                    <span className="text-[11px] font-semibold text-signal font-tabular uppercase tracking-wider">AI Parser Active</span>
                  </div>
                  <div className="text-sm text-ivory/80 font-medium leading-relaxed mb-3">
                    "3 acre industrial land near Ghaziabad under ₹5 Cr"
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[['Category','Industrial'],['Area','3 Acres'],['Location','Ghaziabad'],['Budget','≤ ₹5 Cr']].map(([k,v]) => (
                      <span key={k} className="text-[11px] font-tabular bg-white/10 border border-white/15 text-ivory/70 px-2 py-0.5 rounded-[3px]">
                        <span className="text-ivory/40">{k}: </span>{v}
                      </span>
                    ))}
                  </div>
                  <div className="mt-3 pt-3 border-t border-white/8 text-[11px] text-signal font-tabular">
                    → {stats.plots} listings matched
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Steps 2, 3, 4 — thinner, horizontal */}
            <motion.div variants={cardItem} className="grid grid-cols-1 md:grid-cols-3 gap-0 border-t border-white/10">
              {/* Step 2 */}
              <div className="py-10 md:pr-10 border-b md:border-b-0 md:border-r border-white/10">
                <div className="flex items-start gap-4">
                  <span className="font-tabular font-extrabold text-[3.5rem] leading-none text-white/8 select-none shrink-0 -mt-1">02</span>
                  <div>
                    <h3 className="font-serif-headline text-xl font-bold text-ivory leading-tight">
                      <T k="home.how-step2-title">Screened Listings</T>
                    </h3>
                    <p className="mt-2 text-sm text-ivory/50 leading-relaxed">
                      <T k="home.how-step2-text">Every new listing is checked for red flags before it is published.</T>
                    </p>
                    <div className="mt-4 inline-flex items-center gap-1.5 text-[11px] text-moss bg-ivory/10 border border-white/10 px-2.5 py-1 rounded-full font-tabular font-semibold">
                      <ShieldCheck className="w-3 h-3" />
                      Documents reviewed
                    </div>
                  </div>
                </div>
              </div>

              {/* Step 3 */}
              <div className="py-10 md:px-10 border-b md:border-b-0 md:border-r border-white/10">
                <div className="flex items-start gap-4">
                  <span className="font-tabular font-extrabold text-[3.5rem] leading-none text-white/8 select-none shrink-0 -mt-1">03</span>
                  <div>
                    <h3 className="font-serif-headline text-xl font-bold text-ivory leading-tight">
                      <T k="home.how-step3-title">Contact the Owner</T>
                    </h3>
                    <p className="mt-2 text-sm text-ivory/50 leading-relaxed">
                      <T k="home.how-step3-text">Sign in to unlock the owner's number. Speak directly and arrange a visit.</T>
                    </p>
                    <div className="mt-4 text-[11px] text-ivory/35 font-tabular">
                      <T k="home.how-step3-tag">Direct contact, rate-limited →</T>
                    </div>
                  </div>
                </div>
              </div>

              {/* Step 4 */}
              <div className="py-10 md:pl-10">
                <div className="flex items-start gap-4">
                  <span className="font-tabular font-extrabold text-[3.5rem] leading-none text-white/8 select-none shrink-0 -mt-1">04</span>
                  <div>
                    <h3 className="font-serif-headline text-xl font-bold text-ivory leading-tight">
                      <T k="home.how-step4-title">Visit &amp; Close</T>
                    </h3>
                    <p className="mt-2 text-sm text-ivory/50 leading-relaxed">
                      <T k="home.how-step4-text">Inspect with your lawyer, agree terms and complete the paperwork.</T>
                    </p>
                    <div className="mt-4 text-[11px] text-signal font-tabular font-semibold">
                      <T k="home.deal-closure-support">Deal Closure Support →</T>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* 7. TRUST — editorial layout: strong statement left, 3 verification points right */}
      {features.humanReview && (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-[5fr_7fr] gap-10 lg:gap-16 items-start">

          {/* Left: Strong editorial statement */}
          <Reveal>
            <div className="lg:sticky lg:top-24">
              <div className="inline-flex items-center gap-2 mb-5">
                <ShieldCheck className="w-5 h-5 text-moss" />
                <span className="text-xs font-semibold font-tabular text-moss uppercase tracking-wider">Verified listings</span>
              </div>
              <h2 className="font-serif-headline text-3xl sm:text-4xl font-bold text-graphite leading-[1.1]">
                <T k="home.what-does-verified-actually-mean-on">What does "Verified" actually mean on PLOTSS?</T>
              </h2>
              <p className="mt-4 text-sm text-stone leading-relaxed max-w-sm">
                <T k="home.every-plot-carrying-our-deep-moss">Every plot carrying our verified badge has passed legal and physical checks before going live on the marketplace.</T>
              </p>
              {/* Verified count stat */}
              <div className="mt-8 pt-6 border-t border-line">
                <div className="font-tabular text-3xl font-extrabold text-graphite">{verifiedCount}</div>
                <div className="text-xs text-stone mt-1 font-tabular uppercase tracking-wide">Verified listings live today</div>
              </div>
            </div>
          </Reveal>

          {/* Right: 3 verification points as horizontal rule items */}
          <Reveal delay={0.1}>
            <div className="space-y-0">
              {[
                {
                  num: '01',
                  title: 'home.ownership-30-year-title-search',
                  titleDefault: 'Ownership & Title Check',
                  body: 'home.direct-verification-of-government-revenue-land',
                  bodyDefault: 'We check the government land records (khasra/khatauni, registered mutation entries) and the sub-registrar\'s encumbrance certificate to confirm the seller owns the land and it is free of pending disputes.',
                },
                {
                  num: '02',
                  title: 'home.statutory-approvals-nocs',
                  titleDefault: 'Approvals & Land-Use Checks',
                  body: 'home.verification-of-collector-non-agriculture-na',
                  bodyDefault: 'We verify the land-use conversion order, master plan zoning with the local development authority, pollution board clearance (where applicable), and road-access permissions.',
                },
                {
                  num: '03',
                  title: 'home.dgps-physical-boundary-survey',
                  titleDefault: 'Boundary & Site Survey',
                  body: 'home.sub-meter-accurate-differential-gps-coordinate',
                  bodyDefault: 'A precise site survey confirms the plot\'s exact corner boundaries, checks for any encroachment, and verifies the actual road frontage width.',
                },
              ].map((item) => (
                <div key={item.num} className="group flex items-start gap-6 py-7 border-t border-line first:border-t-0">
                  <span className="font-tabular text-[2.5rem] font-extrabold text-graphite/10 select-none shrink-0 leading-none">{item.num}</span>
                  <div>
                    <h3 className="font-serif-headline text-lg font-bold text-graphite leading-tight">
                      <T k={item.title}>{item.titleDefault}</T>
                    </h3>
                    <p className="mt-2 text-sm text-stone leading-relaxed">
                      <T k={item.body}>{item.bodyDefault}</T>
                    </p>
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-moss shrink-0 mt-0.5 ml-auto opacity-60 group-hover:opacity-100 transition-opacity" />
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>
      )}

      {/* 8. "FOR BROKERS & AGENTS" CTA BANNER (Distinct visual treatment, directing to broker signup) */}
      {features.brokers && (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div
          id="broker-cta-banner"
          className="relative overflow-hidden paint-clay text-ivory rounded-md border border-clay p-8 lg:p-10 flex flex-col md:flex-row items-center justify-between gap-6 shadow-md"
        >
          {/* Soft highlight glow in the corner — reads as premium, not a flat CTA block */}
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-ivory/15 blur-3xl pointer-events-none" aria-hidden="true" />
          <div className="relative space-y-2 max-w-xl">
              <h2 className="font-serif-headline text-2xl sm:text-3xl font-bold leading-tight">
              <T k="home.are-you-an-industrial-broker-or">Are you an Industrial Broker or Land Consultant?</T>
            </h2>
            <p className="text-sm text-ivory/90 leading-relaxed">
              <T k="home.list-your-client-mandates-with-ai">List your client mandates with AI-generated dossiers, receive direct institutional buyer leads with verified budgets, and showcase your verified RERA credential page.</T>
            </p>
          </div>

          <div className="relative flex flex-col sm:flex-row gap-3 shrink-0">
            <button
              id="broker-banner-signup-btn"
              onClick={() => onNavigate('broker_dashboard')}
              className="paint-graphite hover:bg-ink-3 text-ivory font-bold text-xs uppercase tracking-wider px-6 py-3 rounded-sm border border-graphite transition-colors cursor-pointer text-center font-tabular shadow-sm"
            >
              <T k="home.open-broker-dashboard">Open Broker Dashboard</T>
            </button>
            <button
              id="broker-banner-profile-btn"
              onClick={() => onNavigate('broker_profile')}
              className="bg-transparent hover:bg-black/15 text-ivory font-semibold text-xs uppercase tracking-wider px-5 py-3 rounded-sm border border-ivory transition-colors cursor-pointer text-center font-tabular"
            >
              <T k="home.view-public-broker-profile">View Public Broker Profile</T>
            </button>
          </div>
        </div>
      </section>
      )}

      {/* 9. TESTIMONIALS — editorial quote layout with strong typography */}
      <Show k="home.testimonials">
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <Reveal className="mb-10">
          <h2 className="font-serif-headline text-3xl font-bold text-graphite">
            <T k="home.trusted-by-manufacturing-leaders-3pl-funds">Trusted by Buyers & Owners in NCR</T>
          </h2>
        </Reveal>

        <motion.div
          variants={cardStagger}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: '-60px' }}
          className="grid grid-cols-1 md:grid-cols-3 gap-0 border border-line rounded-md overflow-hidden"
        >
          {/* Testimonial 1 — dark first cell */}
          <motion.div variants={cardItem} className="paint-graphite p-7 flex flex-col justify-between border-b md:border-b-0 md:border-r border-white/10">
            <p className="text-base text-ivory/80 leading-relaxed font-medium">
              "<T k="home.testimonial-1-quote">We were looking for a plot near Indirapuram for over a year. PLOTSS showed us the land records and mutation status upfront, so we knew what we were buying before the first visit.</T>"
            </p>
            <div className="mt-8 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full paint-trust flex items-center justify-center font-bold text-xs text-ivory shrink-0">RS</div>
              <div>
                <span className="font-bold text-xs text-ivory block"><T k="home.testimonial-1-name">Rohit Sharma</T></span>
                <span className="text-[11px] text-ivory/45 font-tabular"><T k="home.testimonial-1-role">Buyer, Ghaziabad</T></span>
              </div>
              <div className="ml-auto text-clay text-xs tracking-tighter">★★★★★</div>
            </div>
          </motion.div>

          {/* Testimonial 2 — ivory middle */}
          <motion.div variants={cardItem} className="bg-ivory p-7 flex flex-col justify-between border-b md:border-b-0 md:border-r border-line">
            <p className="text-base text-graphite/80 leading-relaxed font-medium">
              "<T k="home.testimonial-2-quote">The site survey confirmed the boundary and road frontage exactly as listed. No surprises when our own engineer inspected the plot in Noida.</T>"
            </p>
            <div className="mt-8 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full paint-moss flex items-center justify-center font-bold text-xs text-ivory shrink-0">PV</div>
              <div>
                <span className="font-bold text-xs text-graphite block"><T k="home.testimonial-2-name">Priya Verma</T></span>
                <span className="text-[11px] text-stone font-tabular"><T k="home.testimonial-2-role">Buyer, Noida</T></span>
              </div>
              <div className="ml-auto text-clay text-xs tracking-tighter">★★★★★</div>
            </div>
          </motion.div>

          {/* Testimonial 3 — white last */}
          <motion.div variants={cardItem} className="bg-white p-7 flex flex-col justify-between">
            <p className="text-base text-graphite/80 leading-relaxed font-medium">
              "<T k="home.testimonial-3-quote">Listing our family plot in New Delhi was simple — the AI helped write a clear description, and we started getting genuine buyer enquiries within days.</T>"
            </p>
            <div className="mt-8 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full paint-clay flex items-center justify-center font-bold text-xs text-ivory shrink-0">AK</div>
              <div>
                <span className="font-bold text-xs text-graphite block"><T k="home.testimonial-3-name">Anil Khanna</T></span>
                <span className="text-[11px] text-stone font-tabular"><T k="home.testimonial-3-role">Owner, New Delhi</T></span>
              </div>
              <div className="ml-auto text-clay text-xs tracking-tighter">★★★★★</div>
            </div>
          </motion.div>
        </motion.div>
      </section>
      </Show>

      {/* 10. BLOG / CONTENT PREVIEW (3 Cards) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-16">
        <div className="flex items-end justify-between mb-8">
          <div>
            <h2 className="font-serif-headline text-3xl font-bold text-graphite">
              <T k="home.industrial-land-due-diligence-insights">Market Intelligence</T>
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {blog.map((post, idx) => {
            // Abstract SVG patterns per article — topographic lines themed to land/industrial content
            const patterns = [
              // Industrial / technical — circuit-like grid
              <svg key="p0" viewBox="0 0 280 120" xmlns="http://www.w3.org/2000/svg" className="w-full h-full" aria-hidden="true">
                <rect width="280" height="120" fill="var(--c-graphite)" />
                {[0,40,80,120,160,200,240,280].map(x => <line key={x} x1={x} y1="0" x2={x} y2="120" stroke="var(--c-signal)" strokeWidth="0.4" strokeOpacity="0.35"/>)}
                {[0,30,60,90,120].map(y => <line key={y} x1="0" y1={y} x2="280" y2={y} stroke="var(--c-signal)" strokeWidth="0.4" strokeOpacity="0.35"/>)}
                <path d="M20 80 L60 40 L100 60 L140 30 L180 55 L220 35 L260 50" fill="none" stroke="var(--c-clay)" strokeWidth="2" strokeLinecap="round"/>
                <path d="M20 95 L60 65 L100 80 L140 50 L180 70 L220 52 L260 65" fill="none" stroke="var(--c-clay)" strokeWidth="1" strokeOpacity="0.5" strokeLinecap="round"/>
                <circle cx="60" cy="40" r="3" fill="var(--c-signal)" />
                <circle cx="140" cy="30" r="3" fill="var(--c-signal)" />
                <circle cx="220" cy="35" r="3" fill="var(--c-signal)" />
              </svg>,
              // Land / survey — topographic contour rings
              <svg key="p1" viewBox="0 0 280 120" xmlns="http://www.w3.org/2000/svg" className="w-full h-full" aria-hidden="true">
                <rect width="280" height="120" fill="var(--c-trust)" />
                {[100,80,60,45,32,22,14,8].map((r, i) => (
                  <ellipse key={i} cx="140" cy="60" rx={r*2.2} ry={r} fill="none" stroke="var(--c-ivory)" strokeWidth="0.6" strokeOpacity={0.12 + i*0.04}/>
                ))}
                <ellipse cx="140" cy="60" rx="28" ry="13" fill="var(--c-ivory)" fillOpacity="0.08"/>
                <path d="M40 60 Q140 20 240 60 Q140 100 40 60Z" fill="none" stroke="var(--c-signal)" strokeWidth="1" strokeOpacity="0.4"/>
              </svg>,
              // Market / data — bar chart bars
              <svg key="p2" viewBox="0 0 280 120" xmlns="http://www.w3.org/2000/svg" className="w-full h-full" aria-hidden="true">
                <rect width="280" height="120" fill="var(--c-moss)" />
                {[0,1,2,3,4,5,6,7,8,9,10,11,12].map((i) => {
                  const h = 20 + Math.abs(Math.sin(i * 1.3)) * 75;
                  return <rect key={i} x={12 + i * 20} y={120 - h} width="12" height={h} fill="var(--c-ivory)" fillOpacity={0.12 + (i%3)*0.06}/>;
                })}
                <polyline points="18,85 38,55 58,70 78,40 98,60 118,30 138,50 158,35 178,55 198,42 218,62 238,45 258,58" fill="none" stroke="var(--c-signal)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>,
            ];
            return (
            <Link
              key={post.id}
              href={`/blog/${post.slug}`}
              className="bg-white rounded-2xl border border-line/60 hover:border-graphite/30 transition-all duration-200 flex flex-col justify-between group shadow-[0_2px_12px_rgba(7,29,51,0.07)] hover:shadow-[0_12px_40px_rgba(7,29,51,0.14)] hover:-translate-y-1.5 active:scale-[0.98] overflow-hidden"
              style={{ transitionTimingFunction: 'cubic-bezier(0.23,1,0.32,1)' }}
            >
              {/* Article visual header band */}
              <div className="relative h-[110px] overflow-hidden shrink-0">
                {patterns[idx % patterns.length]}
                {/* Tag pill overlay */}
                <div className="absolute bottom-2.5 left-3 flex items-center gap-2">
                  <span className="bg-white/90 text-graphite text-[11px] font-bold px-2.5 py-0.5 rounded-[3px] font-tabular uppercase tracking-wider backdrop-blur-sm">
                    {post.tag}
                  </span>
                  <span className="bg-black/30 text-ivory text-[11px] px-2 py-0.5 rounded-[3px] font-tabular backdrop-blur-sm">
                    {post.readTime}
                  </span>
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-serif-headline text-lg font-bold text-graphite group-hover:text-clay transition-colors leading-snug">
                    {post.title}
                  </h3>
                  <p className="mt-2 text-xs text-stone leading-relaxed line-clamp-3">
                    {post.excerpt}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-line flex items-center justify-between text-xs font-semibold text-graphite">
                  <span className="text-[11px] text-stone font-tabular">{post.date}</span>
                  <span className="group-hover:text-clay flex items-center gap-1">
                    Read Article <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </Link>
            );
          })}
        </div>
      </section>

      {/* 11. FINAL CINEMATIC CTA — Two routes: Explore Land / List Property */}
      <section className="relative w-full overflow-hidden">
        {/* Full-bleed photo with dark overlay */}
        <div className="absolute inset-0" aria-hidden="true">
          <Image
            src="/listings/plotted-aerial.jpg"
            alt=""
            fill
            sizes="100vw"
            className="object-cover object-center"
          />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(135deg, rgba(7,29,51,0.96) 0%, rgba(7,29,51,0.82) 50%, rgba(255,133,11,0.30) 100%)' }} />
        </div>

        {/* Topographic texture */}
        <svg className="absolute inset-0 w-full h-full opacity-[0.05] pointer-events-none" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="cta-topo" width="60" height="60" patternUnits="userSpaceOnUse">
              <path d="M0 30 Q15 15 30 30 Q45 45 60 30" fill="none" stroke="var(--c-ivory)" strokeWidth="0.8"/>
              <path d="M0 15 Q15 0 30 15 Q45 30 60 15" fill="none" stroke="var(--c-ivory)" strokeWidth="0.5"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#cta-topo)"/>
        </svg>

        <div className="relative z-10 container-site py-24 lg:py-32">
          <Reveal>
            <div className="max-w-2xl">
              {/* Faint location pin motif — brand echo, no kicker text */}
              <div className="mb-6 w-12 h-12 rounded-xl paint-clay flex items-center justify-center shadow-lg">
                <MapPin className="w-6 h-6 text-white" />
              </div>

              <h2
                className="font-serif-headline font-extrabold text-ivory leading-[1.06]"
                style={{ fontSize: 'clamp(2rem, 4.5vw, 3.8rem)' }}
              >
                <T k="home.cta-headline">The right land, found faster.</T>
              </h2>

              <p className="mt-4 text-base text-ivory/60 leading-relaxed max-w-lg">
                <T k="home.cta-body">PLOTSS brings industrial, commercial and residential land into one verified marketplace — so buyers find exactly what they need, and owners reach buyers who are ready to move.</T>
              </p>

              <div className="mt-10 flex flex-col sm:flex-row gap-4">
                <motion.button
                  onClick={() => onNavigate('search')}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                  className="paint-clay text-white font-bold text-sm px-8 py-4 rounded-md shadow-xl flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <T k="home.cta-explore-btn">Explore Land</T>
                </motion.button>
                <motion.button
                  onClick={() => onNavigate('post_property')}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                  className="bg-white/10 hover:bg-white/18 border border-white/25 text-white font-semibold text-sm px-8 py-4 rounded-md flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
                >
                  <TrendingUp className="w-4 h-4" />
                  <T k="home.cta-list-btn">List Your Property</T>
                </motion.button>
              </div>

              {/* Micro-stats below CTAs */}
              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-ivory/40 font-tabular">
                <span><span className="text-ivory/70 font-semibold">{stats.plots}</span> verified plots</span>
                <span>·</span>
                <span><span className="text-ivory/70 font-semibold">{stats.cities}</span> cities</span>
                <span>·</span>
                <span>Free to search · No brokerage</span>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

    </div>
  );
};

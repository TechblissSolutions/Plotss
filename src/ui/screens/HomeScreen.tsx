'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, GitCompareArrows, Heart, MapPin, Search } from 'lucide-react';
import { listingTransactionLabel } from '@/lib/marketplace';
import { Show, T, useContent } from '../content';
import type { Listing, ScreenId } from '../types';
import { useData } from '../data/DataProvider';
import { IndiaMap, type MapCity } from '../components/IndiaMap';
import { ListingPhoto } from '../components/ListingPhoto';
import { SiteInspection } from '../inspection/SiteInspection';
import { StudioShowcase } from '../bay04/StudioShowcase';

const categories = [
  { name: 'Warehouses', filter: 'Warehousing', source: '/listings/warehouse-2.jpg', description: <T k="home.cat-warehousing">Check usable space, loading access and monthly charges.</T> },
  { name: 'Industrial land', filter: 'Industrial', source: '/listings/industrial-3.jpg', description: <T k="home.cat-industrial">Check contiguous area, frontage and the narrowest approach.</T> },
  { name: 'Commercial', filter: 'Commercial', source: '/listings/aurora-layout.jpg', description: <T k="home.cat-commercial">Browse commercial and mixed-use properties.</T> },
  { name: 'Residential', filter: 'Residential', source: '/listings/plotted-aerial.jpg', description: <T k="home.cat-residential">Browse residential plots and developments.</T> },
] as const;

const mapPositions: Record<string, [number, number]> = { Ghaziabad: [31.9, 32.6], Noida: [31.5, 33.1], 'New Delhi': [30.6, 32.9] };
const comingSoon: [string, string, number, number][] = [
  ['Sonipat', 'Haryana', 30.3, 31.9], ['Lucknow', 'Uttar Pradesh', 35, 36], ['Ahmedabad', 'Gujarat', 17.2, 44],
  ['Bengaluru', 'Karnataka', 27.2, 80.2], ['Bhubaneswar', 'Odisha', 62.5, 53.2], ['Chandigarh', 'Punjab', 30.6, 25.3], ['Hyderabad', 'Telangana', 31, 65.4],
];

interface HomeScreenProps {
  opening?: ReactNode;
  onNavigate: (screen: ScreenId, slug?: string) => void;
  onSearchQuerySubmit: (query: string) => void;
  onSearchFilters: (params: URLSearchParams) => void;
  savedIds: string[];
  onToggleSave: (id: string) => void;
  onAddToCompare: (listing: Listing) => void;
  comparedIds: string[];
}

export function HomeScreen({ opening, onNavigate, onSearchQuerySubmit, onSearchFilters, savedIds, onToggleSave, onAddToCompare, comparedIds }: HomeScreenProps) {
  const { listings, cities, cityList, blog, stats, categoryCounts, features, homeInventory } = useData();
  const { texts } = useContent();
  const categoryOptions = opening ? categories.slice(0, 2) : categories;
  const totalLabel = opening ? homeInventory?.total : stats.plots;
  const countsUnavailable = homeInventory && ((opening ? homeInventory.total === null : !stats.plots) ||
    cities.some(({ name }) => homeInventory.cityCounts[name] === undefined) ||
    categoryOptions.some(({ filter }) => categoryCounts[filter] === undefined));
  const [query, setQuery] = useState('');
  const mapCities = cities.flatMap<MapCity>((item) => {
    const position = mapPositions[item.name];
    return position ? [{ slug: item.name, name: item.name, state: item.state, leftPct: position[0], topPct: position[1],
      plotCount: homeInventory?.cityCounts[item.name] }] : [];
  });
  const comingSoonMapCities = comingSoon.map<MapCity>(([name, state, leftPct, topPct]) => ({ slug: name, name, state, leftPct, topPct, plotCount: 0, comingSoon: true }));
  const localities = [...new Set(listings.map(({ microMarket }) => microMarket).filter(Boolean))];
  const testimonials = [1, 2, 3].flatMap((index) => {
    const quote = texts['home.testimonial-' + index + '-quote'];
    const name = texts['home.testimonial-' + index + '-name'];
    return quote && name ? [{ quote, name, role: texts['home.testimonial-' + index + '-role'] }] : [];
  });

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filters = new URLSearchParams({ filtered: '1' });
    const fields = new FormData(event.currentTarget);
    for (const name of ['category', 'type', 'city']) {
      const value = fields.get(name);
      if (typeof value === 'string' && value) filters.set(name, value);
    }
    onSearchFilters(filters);
  }

  const searchControls = <>
        <form action="/search" aria-label="Find a property" onSubmit={search} className="corridor-search">
          <input type="hidden" name="filtered" value="1" />
          <label className="market-label corridor-location">Location
            <select name="city" aria-label="Location" className="market-field">
              <option value="">All locations</option>{cityList.map((place) => <option key={place.slug} value={place.name}>{place.name}</option>)}
            </select>
          </label>
          <label className="market-label min-w-0">Property type
            <select name="category" aria-label="Property type" className="market-field">
              <option value="">Any type</option>{categoryOptions.map((item) => <option key={item.filter} value={item.filter}>{item.name}</option>)}
            </select>
          </label>
          <label className="market-label min-w-0">Transaction
            <select name="type" aria-label="Transaction" className="market-field">
              <option value="">Any deal</option><option value="rent">Rent</option><option value="lease">Lease</option><option value="sale">Buy</option>
            </select>
          </label>
          <button className="market-primary corridor-submit" type="submit"><Search aria-hidden="true" size={17} /> Search listings</button>
        </form>
        <details className="corridor-text-search">
          <summary className="corridor-link">Search in your own words</summary>
          <form action="/search" className="mt-2 flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); if (query.trim()) onSearchQuerySubmit(query.trim()); }}>
            <label className="market-label min-w-0 flex-1"><T k="home.natural-language-parser-active">Describe your search</T>
              <input name="q" className="market-field" required={Boolean(opening)} value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <button className="market-secondary" type="submit" disabled={!opening && !query.trim()}>Search</button>
          </form>
        </details>
  </>;

  const matchBand = opening ? <section className="bay04-match container-site">
    <div>
      <h2 className="market-heading"><T k="bay04.match-title">Check what fits before you visit</T></h2>
      <p><T k="bay04.match-intro">Compare your operating requirements against what a property actually states.</T></p>
      <Link href="/match" className="market-link"><T k="bay04.match-action">Build a requirement</T></Link>
    </div>
    <dl className="bay04-example">
      <div><dt>Illustrative approach requirement</dt><dd>9 m</dd></div>
      <div><dt>Illustrative bottleneck</dt><dd>7.5 m</dd></div>
      <div><dt><T k="bay04.match-shortfall">Approach shortfall</T></dt><dd>1.5 m</dd></div>
      <div><dt><T k="bay04.match-cost-basis">Cost basis</T></dt><dd><T k="bay04.match-cost-unconfirmed">Ask which charges are included</T></dd></div>
    </dl>
  </section> : <div className="border-b border-line bg-sand/45">
      <div className="container-site flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 sm:py-4">
        <p className="text-sm"><strong>Have specific requirements?</strong><span className="ml-2 text-stone">See what fits and what still needs confirmation.</span></p>
        <div className="flex flex-wrap gap-x-5"><Link href="#featured-properties" className="market-link">Browse featured properties</Link><Link href="/match" className="market-link">Match requirements <ArrowRight aria-hidden="true" size={17} /></Link></div>
      </div>
    </div>;

  const categoryBand = <section id={opening ? 'property-types' : undefined} className="container-site scroll-mt-24 py-9 sm:py-12">
      <h2 className="market-heading mb-5"><T k="home.explore-by-land-classification">Explore by property type</T></h2>
      <div className={opening ? 'bay04-categories' : 'grid gap-3 md:grid-cols-2 lg:gap-4'}>
        {categoryOptions.map((item) => <Link key={item.filter} href={'/search?' + new URLSearchParams({ category: item.filter, filtered: '1' })}
          className="group grid min-w-0 grid-cols-[minmax(90px,0.46fr)_1fr] items-center gap-3 rounded-md border border-line p-2.5 transition-colors hover:border-clay sm:gap-5">
          <div className="relative aspect-[1.4] min-h-24 w-full min-w-0 overflow-hidden rounded-sm bg-sand sm:aspect-[1.65]">
            <Image src={item.source} alt="" fill sizes="(min-width: 1280px) 200px, (min-width: 768px) 16vw, 30vw" fetchPriority="low" className="object-cover" />
          </div>
          <div className="min-w-0 py-1 pr-1">
            <h3 className="font-display text-lg font-extrabold sm:text-xl">{item.name}</h3>
            <p className="mt-1 text-sm leading-snug text-stone">{item.description}</p>
            <span className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-clay">Browse <span className="hidden sm:inline">{categoryCounts[item.filter]}</span> listings <ArrowRight aria-hidden="true" size={15} /></span>
          </div>
        </Link>)}
      </div>
    </section>;

  const inspection = <SiteInspection offers={listings} editorial={Boolean(opening)} />;
  const evidence = <div>
    <h2 className="market-heading"><T k="home.read-listing-evidence">How to read listing evidence</T></h2>
    <p className="mt-3 text-stone"><T k="home.reviewed-facts-specific">A review applies to the fact and evidence shown on the listing. Ask the lister about open questions before you travel.</T></p>
    {opening && <p className="mt-2 text-sm text-stone"><T k="bay04.evidence-scope">Open the reviewed fact to see its date, the evidence type and any reviewer details displayed on that listing.</T></p>}
    {texts['home.ticker-note'] && <p className="mt-2 text-sm"><T k="home.ticker-note">Read the property details before arranging a visit.</T></p>}
    <details className="mt-4 rounded-sm border border-line bg-white p-3">
      <summary className="cursor-pointer font-semibold">From listing to visit</summary>
      <dl className="mt-3 space-y-3 text-sm">
        <div><dt className="font-bold"><T k="home.how-step2-title">Read the listing</T></dt><dd className="text-stone"><T k="home.how-step2-text">Check asking terms, availability and any reviewed measurements.</T></dd></div>
        <div><dt className="font-bold"><T k="home.how-step3-title">Contact the owner</T></dt><dd className="text-stone"><T k="home.how-step3-text">Sign in to enquire or arrange a visit.</T> {texts['home.how-step3-tag']}</dd></div>
        <div><dt className="font-bold"><T k="home.how-step4-title">Visit and review</T></dt><dd className="text-stone"><T k="home.how-step4-text">Inspect the property and review the terms with your own advisers.</T> {texts['home.deal-closure-support']}</dd></div>
      </dl>
    </details>
  </div>;
  const agency = features.brokers && <div id="broker-cta-banner" className="border-t border-line pt-4">
    <h3 className="font-display font-bold"><T k="home.are-you-an-industrial-broker-or">Manage listings as an agency</T></h3>
    <p className="mt-1 text-sm text-stone"><T k="home.agency-list-and-respond">Publish agency listings, share your broker profile and respond to buyer enquiries.</T></p>
    <div className="mt-2 flex flex-wrap gap-x-4">
      {opening ? <>
        <Link id="broker-banner-signup-btn" href="/dashboard/broker" className="market-link"><T k="home.open-broker-dashboard">Open broker dashboard</T></Link>
        <Link href="/contact" className="market-link"><T k="footer.company.contact">Contact</T></Link>
      </> : <>
        <button id="broker-banner-signup-btn" className="market-link" onClick={() => onNavigate('broker_dashboard')}><T k="home.open-broker-dashboard">Open broker dashboard</T></button>
        <button id="broker-banner-profile-btn" className="market-link" onClick={() => onNavigate('broker_profile')}><T k="home.view-public-broker-profile">View public broker profile</T></button>
      </>}
    </div>
  </div>;
  const postListing = <div className="min-w-0">
    <h2 className="market-heading"><T k="home.cta-headline">List a property</T></h2>
    <p className="mt-3 text-stone"><T k="home.marketplace-purpose">Share the asking terms and practical details buyers need before arranging a visit.</T></p>
    {opening ? <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
      <Link href="/post-listing" className="market-primary"><T k="home.cta-list-btn">Post a listing</T> <ArrowRight aria-hidden="true" size={16} /></Link>
      <Link href="/search" className="market-link"><T k="home.cta-explore-btn">Explore listings</T></Link>
    </div> : <>
      <Link href="/post-listing" className="market-primary mt-4"><T k="home.cta-list-btn">Post a listing</T> <ArrowRight aria-hidden="true" size={16} /></Link>
      <Link href="/search" className="market-link ml-4"><T k="home.cta-explore-btn">Explore listings</T></Link>
    </>}
    {!opening && agency && <div className="mt-5">{agency}</div>}
  </div>;

  return <main className={`bg-white text-graphite${opening ? ' bay04-market' : ''}`}>
    {opening ? <>
      {opening}
      <section id="property-search" tabIndex={-1} aria-label="Property search" className="bay04-search">
        <div className="container-site py-5 sm:py-7">
          {searchControls}
          <a className="market-link bay04-featured-shortcut" href="#featured-properties"><T k="bay04.browse-featured">Browse featured properties</T> <ArrowRight aria-hidden="true" size={16} /></a>
        </div>
      </section>
    </> : <section className="corridor-hero">
      <picture className="corridor-image">
        <source media="(max-width: 760px)" srcSet="/corridor/corridor-small.webp" />
        <img src="/corridor/corridor.webp" alt="" width={1536} height={1024} fetchPriority="high" />
      </picture>
      <div className="container-site corridor-content">
        <h1 className="corridor-title"><T k="home.hero-title">Find space for what’s next.</T></h1>
        <p className="corridor-lede"><T k="home.hero-subtitle">Warehouses and industrial plots across Delhi&nbsp;NCR.</T></p>
        <a href="#site-inspection" className="corridor-link">Explore a sample site in 3D</a>
        {searchControls}
        <small className="corridor-caption">Illustrative industrial panorama</small>
      </div>
    </section>}

    {opening ? <>{inspection}{categoryBand}</> : <>{matchBand}{categoryBand}</>}

    <section id="featured-properties" className="scroll-mt-24 border-y border-line bg-ivory">
      <div className="container-site py-9 sm:py-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <h2 className="market-heading"><T k="home.featured-title">Featured properties</T></h2>
          <Link id="featured-view-all-btn" href="/search" className="market-link">
            {totalLabel ? `View all ${totalLabel} ${String(totalLabel) === '1' ? 'listing' : 'listings'}` : 'View all listings'}
            <ArrowRight aria-hidden="true" size={17} />
          </Link>
        </div>
        {countsUnavailable && <p role="status" className="mb-3 text-sm text-stone">Some listing counts are temporarily unavailable.</p>}
        {!opening && (texts['home.stats.cities'] || texts['home.stats.deals']) && <p className="mb-3 text-sm text-stone">
          {[texts['home.stats.cities'] && `${texts['home.stats.cities']} cities`, texts['home.stats.deals'] && `${texts['home.stats.deals']} deals closed`].filter(Boolean).join(' · ')}
        </p>}
        {listings.length ? <div className={opening ? "bay04-offers" : "grid gap-4 md:grid-cols-3"} data-offers={listings.length}>
          {listings.map((listing) => <article id={'featured-card-' + listing.id} key={listing.id} className="min-w-0 overflow-hidden rounded-md border border-line bg-white">
            <Link href={'/listing/' + listing.slug} tabIndex={-1} aria-hidden="true" className="block">
              <ListingPhoto src={listing.realImageUrl} compactFallback={Boolean(opening)} className="aspect-[1.65]" sizes="(min-width: 768px) 34vw, 95vw" />
            </Link>
            <div className="p-4">
              <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-stone"><MapPin aria-hidden="true" size={15} className="shrink-0" />{[listing.city, listing.microMarket].filter(Boolean).join(' · ')}</p>
              <h3 className="font-display text-lg font-bold leading-tight"><Link className="hover:underline" href={'/listing/' + listing.slug}>{listing.title}</Link></h3>
              <p className="mt-2 text-sm text-stone">{listing.industrialPlot ? 'Industrial plot' : listing.category} · {listingTransactionLabel(listing.listingType)} · {listing.areaDisplay}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                <p className="font-tabular font-bold">{listing.priceDisplay}</p>
                <div className="flex items-center gap-1">
                  <button className="market-icon" type="button" onClick={() => onToggleSave(listing.id)} aria-label={'Save ' + listing.title} aria-pressed={savedIds.includes(listing.id)}><Heart aria-hidden="true" size={17} fill={savedIds.includes(listing.id) ? 'currentColor' : 'none'} /></button>
                  <button className="market-icon" type="button" onClick={() => onAddToCompare(listing)} aria-label={'Compare ' + listing.title} aria-pressed={comparedIds.includes(listing.id)} disabled={!comparedIds.includes(listing.id) && comparedIds.length === 3}><GitCompareArrows aria-hidden="true" size={17} /></button>
                </div>
              </div>
            </div>
          </article>)}
        </div> : <p className="py-6 text-stone">{homeInventory?.previewsAvailable === false
          ? 'Featured listings are temporarily unavailable. Try again shortly.'
          : 'There are no featured listings right now. Browse the marketplace for current offers.'}</p>}
      </div>
    </section>

    {opening ? <div id="property-matching" className="scroll-mt-24">{matchBand}</div> : inspection}

    {localities.length > 0 && <section className="container-site py-8 sm:py-10">
      <h2 className="market-heading"><T k="home.prime-districts-title">Localities in featured listings</T></h2>
      {texts['home.prime-districts-subtitle'] && <p className="mt-2 text-stone"><T k="home.prime-districts-subtitle">Explore the localities in these featured properties.</T></p>}
      <div className="mt-3 flex flex-wrap gap-2">{localities.map((name) => <button className="market-secondary" key={name} onClick={() => onSearchQuerySubmit(name)}>{name} <ArrowRight aria-hidden="true" size={15} /></button>)}</div>
    </section>}

    <section className="container-site grid items-center gap-6 py-10 lg:grid-cols-2">
      <div>
        <h2 className="market-heading">Explore our launch markets</h2>
        <ul className="mt-4 divide-y divide-line border-y border-line">{cities.map((place) => {
          const count = homeInventory?.cityCounts[place.name];
          return <li key={place.name}>
            <Link href={'/search?' + new URLSearchParams({ city: place.name, filtered: '1' })} className="flex items-center justify-between gap-4 py-3 font-semibold hover:text-clay">
              <span>{place.name}<small className="ml-2 font-normal text-stone">{place.state}</small></span>
              {count !== undefined && <span className="shrink-0 text-sm text-stone">{count} {count === 1 ? 'listing' : 'listings'}</span>}
            </Link>
          </li>;
        })}</ul>
        <Link href="/city" className="market-link mt-3">Browse all cities <ArrowRight aria-hidden="true" size={16} /></Link>
      </div>
      <IndiaMap cities={opening ? mapCities : [...mapCities, ...comingSoonMapCities]} onSelectCity={(place) => onSearchFilters(new URLSearchParams({ city: place.name, filtered: '1' }))} />
    </section>

    <section className="border-y border-line bg-ivory">
      <div className={`container-site py-9${opening ? ' bay04-reading' : ' grid gap-7 min-[1080px]:grid-cols-2'}`}>
        {evidence}
        {!opening && postListing}
      </div>
    </section>

    {opening && <>
      <StudioShowcase />
      {agency && <section className="container-site bay04-reading py-8" aria-label="Agency services">{agency}</section>}
    </>}

    <Show k="home.testimonials">{!!testimonials.length && <section className="container-site py-10">
      <h2 className="market-heading"><T k="home.trusted-by-manufacturing-leaders-3pl-funds">Buyer and owner experiences</T></h2>
      <div className="mt-5 grid gap-5 md:grid-cols-3">{testimonials.map(({ quote, name, role }) => <figure key={name}>
        <blockquote>{quote}</blockquote><figcaption className="mt-2 text-sm text-stone">{name}{role ? ' · ' + role : ''}</figcaption>
      </figure>)}</div>
    </section>}</Show>

    {blog.length > 0 && <section className="container-site py-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <h2 className="market-heading"><T k="home.industrial-land-due-diligence-insights">Market Insights</T></h2>
        <Link href="/blog" className="market-link">View all insights <ArrowRight aria-hidden="true" size={16} /></Link>
      </div>
      <div className="grid gap-5 md:grid-cols-3">{blog.map((post) => <article key={post.id} className="border-t border-line pt-4">
        <p className="text-sm text-stone">{post.tag} · {post.readTime}</p>
        <h3 className="mt-1 font-display text-lg font-bold"><Link className="hover:underline" href={'/blog/' + post.slug}>{post.title}</Link></h3>
        <p className="mt-2 text-sm text-stone">{post.excerpt}</p>
      </article>)}</div>
    </section>}
    {opening && <>
      <section className="container-site bay04-reading py-9">
        <h2 className="market-heading"><T k="faq.title">Frequently asked questions</T></h2>
        <details className="bay04-faq">
          <summary><T k="faq.q1">Is it free to post a listing?</T></summary>
          <p><T k="faq.a1">Yes. Posting a listing is free at launch. Every listing is checked before it goes live.</T></p>
        </details>
        <details className="bay04-faq">
          <summary><T k="bay04.faq-match">How do I check if a property fits my brief?</T></summary>
          <p><T k="bay04.faq-match-answer">Enter your must-haves in Smart Match. Each result explains what fits, what falls short and which details need confirmation.</T></p>
        </details>
        <Link href="/faq" className="market-link"><T k="footer.company.faq">FAQ</T> <ArrowRight aria-hidden="true" size={16} /></Link>
      </section>
      <section className="bay04-home-close"><div className="container-site bay04-reading">{postListing}</div></section>
    </>}
  </main>;
}

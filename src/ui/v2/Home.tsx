import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Check, CircleHelp } from "lucide-react";
import { faqLd, jsonLd } from "@/lib/seo";
import type { SiteData } from "@/ui/data/DataProvider";
import { V2Featured, V2Gallery } from "./HomeInteractions";
import "./home.css";

const types = [
  { label: "Warehouses", value: "Warehousing", image: "cat-warehouse.jpg", summary: "Check usable area, loading access and the costs beyond asking rent." },
  { label: "Industrial land", value: "Industrial", image: "cat-land.jpg", summary: "Check frontage, the approach road, tenure and permitted use." },
] as const;
const inspection = [
  { label: "Approach", image: "insp-approach.jpg", description: "Check the narrowest road section, vehicle restrictions and the turning approach." },
  { label: "Entrance", image: "insp-entrance.jpg", description: "Confirm clear gate dimensions and whether loading is at dock or ground level." },
  { label: "Interior", image: "insp-interior.jpg", description: "Measure clear height under the lowest obstruction and identify any unusable area." },
  { label: "Services", image: "insp-infra.jpg", description: "Ask what power, drainage and safety provisions are connected today." },
  { label: "Layout", image: "insp-top.jpg", description: "Compare the usable floor area with the billed area and check circulation space." },
];
const studio = [
  { label: "Warehouse", image: "studio-warehouse.jpg", description: "Loading approach and industrial frontage." },
  { label: "Villa", image: "studio-villa.jpg", description: "Arrival sequence and exterior composition." },
  { label: "Apartment", image: "studio-apartment.jpg", description: "Facade and shared circulation." },
  { label: "Commercial", image: "studio-commercial.jpg", description: "Street frontage and building access." },
];

const questions = [
  { q: "What kinds of property are on Plotss?", a: "The current marketplace focuses on warehouses and industrial land in Delhi NCR. Search shows the published offers and their stated terms." },
  { q: "How do I compare warehouse rental costs?", a: "Confirm the asking rate, billing period and billed area. Add maintenance and other mandatory charges, and record refundable deposits separately." },
  { q: "How is usable area different from billed area?", a: "Usable area is the space you can operate in. Billed area is what the asking rate applies to. Confirm which parts of the property each measurement covers." },
  { q: "Which industrial plot measurements should I confirm?", a: "Check the offered and contiguous area, measured frontage, plot boundaries and the narrowest part of the approach road. Confirm the units in the supporting records." },
  { q: "What should I check before booking a warehouse visit?", a: "Confirm availability, permitted vehicle access, gate dimensions, loading facilities and clear height. Ask about the date and evidence behind each reported fact." },
  { q: "What does verification mean?", a: "A review applies to the individual evidence and fact shown on the listing. Check its review date and reconfirm missing details with the lister." },
  { q: "How do owners and brokers use Plotss?", a: "Owners can post and manage listings. Authorized agency staff can use their workspace to manage assigned inventory, enquiries and visits." },
];

function Action({ href, children, light = false }: { href: string; children: React.ReactNode; light?: boolean }) {
  return <Link className={`v2-action${light ? " v2-action-line" : ""}`} href={href}>{children}<ArrowUpRight size={16} aria-hidden /></Link>;
}

function Heading({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <><p className="v2-label">{label}</p><h2 id={id} className="v2-display">{children}</h2></>;
}

export function V2Home({ data, hero }: { data: SiteData; hero: React.ReactNode }) {
  const published = data.listings.filter(listing => types.some(type => type.value === listing.category));
  return <main className="v2-home">
    {hero}
    <section id="property-search" className="v2-search" aria-label="Property search">
      <div className="v2-shell py-5">
        <form action="/search" aria-label="Find a property" className="v2-search-fields">
          <input type="hidden" name="filtered" value="1" />
          <label>Property type<select name="category"><option value="">Any type</option>{types.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
          <label>Transaction<select name="type"><option value="">Any deal</option><option value="rent">Rent</option><option value="lease">Lease</option><option value="sale">Buy</option></select></label>
          <label>Location<select name="city"><option value="">All locations</option>{data.cityList.map(city => <option key={city.slug} value={city.name}>{city.name}</option>)}</select></label>
          <label>Minimum area<select name="minAcres"><option value="">Any area</option><option value="0.25">¼ acre</option><option value="0.5">½ acre</option><option value="1">1 acre</option><option value="2">2 acres</option></select></label>
          <label>Buy budget (₹ crore)<input name="budgetCr" type="number" min="0.01" step="0.01" placeholder="Any budget" /></label>
          <button className="v2-action" type="submit">Search listings <ArrowRight size={16} aria-hidden /></button>
        </form>
        <details className="v2-search-more mt-4">
          <summary>Advanced search and budget</summary>
          <form action="/search" className="mt-3 flex flex-wrap items-end gap-3" aria-label="Search in your own words">
            <label className="min-w-0 grow">Describe the property or include a budget<input name="q" required maxLength={160} placeholder="Industrial land in Noida under ₹3 crore" /></label>
            <button type="submit" className="v2-action v2-action-line">Search</button>
          </form>
        </details>
      </div>
    </section>

    <section id="inspection" className="v2-night" aria-labelledby="v2-inspect-title"><div className="v2-shell v2-section">
      <div className="v2-intro"><Heading id="v2-inspect-title" label="Property inspection">From road <em>to roof.</em></Heading>
        <p>Follow the route a vehicle takes and check the facts that affect day-to-day use.</p></div>
      <V2Gallery items={inspection} label="Warehouse inspection chapters" illustrative />
      <div className="v2-note-grid"><div><h3>What is connected today?</h3><p>Ask which services are usable now and which still need approval or work.</p></div>
        <div><h3>What will it cost to occupy?</h3><p>Check the rate, billed area, mandatory charges and deposit before comparing offers.</p></div></div>
    </div></section>

    <section id="property-types" className="v2-shell v2-section" aria-labelledby="v2-types-title">
      <Heading id="v2-types-title" label="Property types">Find the right <em>kind of space.</em></Heading>
      <div className="v2-type-grid">{types.map(type => <Link key={type.value} href={`/search?${new URLSearchParams({ category: type.value, filtered: "1" })}`}>
        <div className="v2-image aspect-[16/10]"><Image src={`/v2-editorial/${type.image}`} fill sizes="(min-width: 768px) 46vw, 92vw" alt={`${type.label} design illustration`} /></div>
        <div className="v2-type-title"><h3>{type.label}</h3><ArrowUpRight size={23} aria-hidden /></div><p>{type.summary}</p>
      </Link>)}</div>
    </section>

    <section id="featured-properties" className="v2-paper" aria-labelledby="v2-featured-title"><div className="v2-shell v2-section">
      <div className="v2-intro"><Heading id="v2-featured-title" label="Marketplace">Featured <em>properties.</em></Heading><Action href="/search" light>View all listings</Action></div>
      {data.homeInventory?.total === null && data.homeInventory.previewsAvailable && <p className="v2-empty" role="status">Some listing counts are temporarily unavailable.</p>}
      {published.length ? <V2Featured listings={published} /> : <p className="v2-empty" role="status">{data.homeInventory?.previewsAvailable ? "No featured warehouse or industrial land offers are available right now." : "Featured properties are temporarily unavailable."}</p>}
    </div></section>

    <section id="smart-match" className="v2-concrete" aria-labelledby="v2-match-title"><div className="v2-shell v2-section v2-split">
      <div><Heading id="v2-match-title" label="Smart Match">Find space that <em>fits the work.</em></Heading><p className="v2-lede">List what you need. See where a property fits, falls short or needs confirmation.</p><Action href="/match">Build a requirement</Action></div>
      <dl className="v2-rule-list"><div><dt>Required criteria</dt><dd>Screen for essentials such as minimum usable area, transaction type and location.</dd></div>
        <div><dt>Preferred criteria</dt><dd>Compare alternatives using practical requirements such as road access or loading.</dd></div>
        <div><dt>Information missing</dt><dd>See which facts the lister still needs to confirm.</dd></div></dl>
    </div></section>

    <section id="locations" className="v2-shell v2-section" aria-labelledby="v2-location-title">
      <div className="v2-intro"><Heading id="v2-location-title" label="Explore locations">Industrial corridors <em>across Delhi NCR.</em></Heading><p>Browse by the location relevant to your operation.</p></div>
      <ul className="v2-location-list">{data.cities.map(city => <li key={city.name}><Link href={`/search?${new URLSearchParams({ city: city.name, filtered: "1" })}`}>
        <span><strong>{city.name}</strong><small>{city.state}</small></span><ArrowUpRight size={23} aria-hidden />
      </Link></li>)}</ul>
    </section>

    <section id="trust" className="v2-paper" aria-labelledby="v2-trust-title"><div className="v2-shell v2-section v2-split">
      <div><Heading id="v2-trust-title" label="Verification and trust">Facts you can <em>follow up on.</em></Heading><p className="v2-lede">Read the evidence attached to each fact and ask the lister about anything that remains open.</p><Action href="/faq" light>Read the verification guide</Action></div>
      <ul className="v2-rule-list"><li><Check size={20} aria-hidden /><div><strong>Reviewed evidence</strong><p>Open the reviewed fact to see its source and review date.</p></div></li>
        <li><CircleHelp size={20} aria-hidden /><div><strong>Reported facts</strong><p>Ask the owner or broker to confirm details before you travel.</p></div></li></ul>
    </div></section>

    <section id="plotss-studio" className="v2-night" aria-labelledby="v2-studio-title"><div className="v2-shell v2-section">
      <div className="v2-intro"><Heading id="v2-studio-title" label="Plotss Studio">Property, <em>in focus.</em></Heading><p>Property films, walkthroughs and project sites with client review.</p></div>
      <V2Gallery items={studio} label="Studio design studies" illustrative /><div className="mt-7"><Action href="/contact" light>Discuss a Studio project</Action></div>
    </div></section>

    <section id="professionals" className="v2-shell v2-section" aria-labelledby="v2-professionals-title">
      <Heading id="v2-professionals-title" label="For property professionals">Bring space <em>to market.</em></Heading>
      <div className="v2-pro-row"><h3>Property owners</h3><p>List a property with asking terms and the facts buyers need before a visit.</p><Action href="/post-listing" light>Post a property</Action></div>
      <div className="v2-pro-row"><h3>Brokers and agencies</h3><p>Manage inventory and buyer follow-up in the authorized agency workspace.</p>{data.features.brokers ? <Action href="/dashboard/broker" light>Agency workspace</Action> : <Action href="/contact" light>Contact Plotss</Action>}</div>
    </section>

    <section id="insights" className="v2-paper" aria-labelledby="v2-journal-title"><div className="v2-shell v2-section">
      <div className="v2-intro"><Heading id="v2-journal-title" label="Market education">The Plotss <em>Journal.</em></Heading><Action href="/blog" light>All articles</Action></div>
      {data.blog.length ? <div className="v2-journal">{data.blog.map(post => <article key={post.id}><p className="v2-label">{post.tag}{post.date && ` / ${post.date}`}</p><h3><Link href={`/blog/${post.slug}`}>{post.title}</Link></h3><p>{post.excerpt}</p></article>)}</div> : <p className="v2-empty">Published articles appear here when available.</p>}
    </div></section>

    <section id="faq" className="v2-shell v2-section v2-split" aria-labelledby="v2-faq-title">
      <div><Heading id="v2-faq-title" label="Questions">Asked <em>often.</em></Heading><p className="v2-lede">Practical answers about warehouse and industrial property.</p></div>
      <div className="v2-faq">{questions.map((item, index) => <details key={item.q} open={index === 0}><summary>{item.q}</summary><p>{item.a}</p></details>)}</div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faqLd(questions)) }} />
    </section>

    <section className="v2-close" aria-labelledby="v2-close-title"><Image src="/v2-editorial/cta.jpg" fill sizes="100vw" alt="Illustrative loading bays at dusk" />
      <div className="v2-shell"><Heading id="v2-close-title" label="Explore Plotss">Find your <em>next space.</em></Heading><div className="flex flex-wrap gap-3"><Action href="/search">Explore properties</Action><Action href="/match" light>Find my match</Action></div></div>
    </section>
  </main>;
}

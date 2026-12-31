'use client';
import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { Listing, ScreenId } from '../types';
import { useData } from '../data/DataProvider';
import { VisitRequestForm } from '../components/VisitRequestForm';
import { AvailabilityLabel, CheckAvailability, FactReviewLabel } from '../components/PropertyVerification';
import type { AvailabilityRequest } from '@/lib/verification';
import { ListingMatch } from '@/ui/matching/ListingMatch';
import { T } from '@/ui/content';
import { WarehouseDecision } from '../components/WarehouseDecision';
import { IndustrialLandDecision } from '../components/IndustrialLandDecision';
import type { LandDetail } from '@/lib/industrial-land';
import type { WarehouseDetails } from '@/lib/warehouse';
import { listingTransactionLabel, type EnquiryInput, type EnquiryResult } from '@/lib/marketplace';
import { useHydrated } from '@/lib/use-hydrated';
import { sharedListingUrl } from '@/lib/site-origin';
import { ListingPhoto } from '../components/ListingPhoto';
import { MarketDialog } from '../components/MarketDialog';
import { SiteInspection } from '../inspection/SiteInspection';
import type { QuestionId } from '@/lib/enquiry-questions';
import { AbstractPlotVisual } from '../components/AbstractPlotVisual';
import { ListingHighlights, ListingLocationMap, ListingSpecs, MobileActionBar } from '../components/ListingExtras';
import {
  ShieldCheck,
  Lock,
  Unlock,
  MapPin,
  Share2,
  Bookmark,
  ArrowRight,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Phone,
  Check,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface PropertyDetailScreenProps {
  slug?: string;
  onNavigate: (screen: ScreenId, slug?: string) => void;
  onOpenAuth: () => void;
  isContactUnlocked: boolean;
  onUnlockContact: (listing: Listing) => void;
  /** Fresh listing from the server (preferred over the shared, cached list). */
  listingData?: Listing;
  warehouse?: WarehouseDetails;
  land?: LandDetail;
  buyerRequest?: AvailabilityRequest | null;
  canMatch?: boolean;
  ask?: QuestionId | 'details';
  accountId?: string;
  /** Real owner contact, only present after a successful server-side unlock. */
  contact?: { name: string; phone: string } | null;
  unlocking?: boolean;
  onSubmitEnquiry?: (listing: Listing, input: EnquiryInput) => Promise<EnquiryResult>;
  savedIds: string[];
  onToggleSave: (id: string) => void;
}

export const PropertyDetailScreen: React.FC<PropertyDetailScreenProps> = ({
  slug,
  onNavigate,
  isContactUnlocked,
  onUnlockContact,
  contact,
  listingData,
  warehouse,
  land,
  buyerRequest,
  canMatch,
  ask,
  accountId,
  unlocking,
  onSubmitEnquiry,
  savedIds,
  onToggleSave,
}) => {
  const { listings: ALL_LISTINGS, features } = useData();
  const hydrated = useHydrated();
  // Find current listing or fallback
  const listing = listingData ?? ALL_LISTINGS.find((p) => p.slug === slug) ?? ALL_LISTINGS[0];
  const approach = land?.facts.approach ?? warehouse?.facts.approach;
  const gate = land?.facts.gate ?? warehouse?.facts.gate;

  // Gallery view tabs
  const [activeGalleryTab, setActiveGalleryTab] = useState<'photos' | 'cadastral'>(
    listing.realImageUrl || listing.galleryImages?.length ? 'photos' : 'cadastral'
  );
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [shareStatus, setShareStatus] = useState('');
  const swipeStart = useRef<number>(null);

  const galleryList = listing.galleryImages && listing.galleryImages.length > 0
    ? listing.galleryImages
    : listing.realImageUrl
      ? [listing.realImageUrl]
      : [];
  const changePhoto = (direction: number) => {
    if (galleryList.length > 1) setActivePhotoIndex(index => (index + direction + galleryList.length) % galleryList.length);
  };
  function galleryKeys(event: React.KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    changePhoto(event.key === 'ArrowLeft' ? -1 : 1);
  }
  const gallerySwipe = {
    onTouchStart: (event: React.TouchEvent) => { swipeStart.current = event.changedTouches[0]?.clientX ?? null; },
    onTouchEnd: (event: React.TouchEvent) => {
      if (swipeStart.current === null) return;
      const difference = (event.changedTouches[0]?.clientX ?? swipeStart.current) - swipeStart.current;
      if (Math.abs(difference) > 42) changePhoto(difference > 0 ? -1 : 1);
      swipeStart.current = null;
    },
  };
  
  // Expandable Trust items
  const [expandedDocId, setExpandedDocId] = useState<string | null>(listing.documents[0]?.id || null);

  const [requestType, setRequestType] = useState<EnquiryInput['type']>(ask ? 'callback' : 'visit');
  const [draft, setDraft] = useState<{ note: string; key: string; suggested?: QuestionId; guided?: boolean; request?: string } | undefined>(() =>
    ask ? { note: '', key: 'request', suggested: ask === 'details' ? undefined : ask, guided: true } : undefined);
  const questionOpener = useRef<HTMLElement>(null);
  const isSaved = savedIds.includes(listing.id);
  const goEnquire = (callback = false) => {
    setRequestType(callback ? 'callback' : 'visit');
    document.getElementById('enquiry-schedule-form')?.scrollIntoView({ block: 'start' });
  };
  const draftQuestions = (note: string) => {
    setDraft({ note, key: crypto.randomUUID() });
    goEnquire(true);
  };
  const startQuestions = (suggested?: QuestionId, source?: HTMLElement) => {
    questionOpener.current = source ?? null;
    const request = crypto.randomUUID();
    setDraft(previous => ({ note: previous?.note ?? '', key: previous?.key ?? 'request', suggested, guided: true, request }));
    goEnquire(true);
    requestAnimationFrame(() => document.getElementById('request-heading')?.focus({ preventScroll: true }));
  };
  const discardQuestions = () => {
    setDraft({ note: '', key: crypto.randomUUID() });
    const source = questionOpener.current;
    questionOpener.current = null;
    requestAnimationFrame(() => source?.focus());
  };

  const others = ALL_LISTINGS.filter((p) => p.id !== listing.id);
  const similarListings = others.slice(0, 3);
  const [descOpen, setDescOpen] = useState(false);
  const citySlug = listing.city.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const contactDigits = (contact?.phone ?? listing.ownerPhone).replace(/\D/g, '');
  return (
    <div id="property-detail-page" className="min-h-screen bg-ivory text-graphite pb-24 lg:pb-10">
      
      {/* Top Breadcrumb & Actions Strip */}
      <div className="bg-white border-b border-line py-3">
        <div className="container-site flex flex-wrap items-center justify-between gap-3 text-xs font-tabular">
          <div className="flex min-w-0 max-w-full items-center gap-2 text-stone">
            <button 
              onClick={() => onNavigate('search')} 
              className="hover:text-graphite flex items-center gap-1 cursor-pointer font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Search</span>
            </button>
            <span>/</span>
            <a href={`/city/${citySlug}`} className="text-graphite hover:text-clay">{listing.city}</a>
            <span>/</span>
            <span className="text-stone truncate min-w-0 max-w-[110px] sm:max-w-xs">{listing.title}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onToggleSave(listing.id)}
              disabled={!hydrated}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                isSaved 
                  ? 'paint-graphite text-ivory border-graphite' 
                  : 'bg-white text-graphite border-line hover:border-graphite'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5 text-signal" />
              <span>{isSaved ? 'Saved to Dossier' : 'Save Plot'}</span>
            </button>

            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(sharedListingUrl(window.location.origin, listing.slug));
                  setShareStatus('Property link copied.');
                } catch {
                  setShareStatus('Copy the property link from your address bar.');
                }
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-line bg-white text-xs font-semibold text-graphite hover:border-graphite cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share Dossier</span>
            </button>
            <span className="sr-only" aria-live="polite">{shareStatus}</span>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="container-site pt-8">
        
        <div className="property-heading grid items-end gap-3 border-b border-line pb-4 lg:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-stone">
              {listing.industrialPlot ? 'Industrial plot' : listing.category} · {listingTransactionLabel(listing.listingType)}
            </p>
            <h1 className="mt-1 break-words font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{listing.title}</h1>
            <p className="mt-2 flex items-start gap-2 text-sm text-stone">
              <MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>{[listing.microMarket, listing.city, listing.state].filter(Boolean).join(' · ')}</span>
            </p>
          </div>
          <div className="font-tabular lg:max-w-80 lg:text-right">
            <p className="break-words text-xl font-extrabold md:text-2xl">{listing.priceDisplay || 'Ask the lister for the price'}</p>
            <p className="text-sm text-stone">{listing.pricePerUnit || 'Current base asking terms'}</p>
          </div>
        </div>

        <div className="mt-5 grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(330px,1fr)]">
          <div className="min-w-0 space-y-4">
            <section aria-label="Property gallery" onKeyDown={galleryKeys} className="overflow-hidden rounded-md border border-line bg-white">
              {(listing.industrialPlot || activeGalleryTab === 'photos') && galleryList.length > 0 ?
                <div className="relative" {...gallerySwipe}>
                  <ListingPhoto src={galleryList[activePhotoIndex]} alt={listing.title + ' site photo ' + (activePhotoIndex + 1)}
                    sizes="(min-width: 1320px) 810px, (min-width: 1024px) 60vw, 100vw" eager className="aspect-[1.6] sm:aspect-[1.95]" />
                  {galleryList.length > 1 && <>
                    <button type="button" className="market-secondary absolute left-2 top-1/2 -translate-y-1/2 px-2.5" aria-label="Previous photo"
                      onClick={() => changePhoto(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
                    <button type="button" className="market-secondary absolute right-2 top-1/2 -translate-y-1/2 px-2.5" aria-label="Next photo"
                      onClick={() => changePhoto(1)}><ChevronRight size={20} aria-hidden="true" /></button>
                  </>}
                </div> : activeGalleryTab === 'cadastral' && !listing.industrialPlot ?
                  <div className="relative aspect-[1.55] overflow-hidden bg-sand"><AbstractPlotVisual variant="hero" geometryType={listing.plotGeometryType}
                    areaDisplay={listing.areaDisplay} roadWidth={listing.roadWidth} category={listing.category} /></div>
                : <ListingPhoto className="aspect-[1.8]" sizes="100vw" />}
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-3 py-1 text-sm text-stone">
                <span aria-live="polite">{galleryList.length > 0 && activeGalleryTab === 'photos'
                  ? 'Photo ' + (activePhotoIndex + 1) + ' of ' + galleryList.length : activeGalleryTab === 'cadastral' ? 'Illustration for reference' : 'Photos have not been provided'}</span>
                <div className="flex flex-wrap items-center gap-2">
                  {galleryList.length > 0 && (listing.industrialPlot || activeGalleryTab === 'photos') && <button type="button" className="market-secondary" onClick={() => setPhotoOpen(true)}>Expand photos</button>}
                  {!listing.industrialPlot && <>
                    {galleryList.length > 0 && <button type="button" aria-pressed={activeGalleryTab === 'photos'} className="market-secondary" onClick={() => setActiveGalleryTab('photos')}>Photos</button>}
                    <button type="button" aria-pressed={activeGalleryTab === 'cadastral'} className="market-secondary" onClick={() => setActiveGalleryTab('cadastral')}>Illustrative outline</button>
                  </>}
                </div>
              </div>
            </section>
            {land && listing.askingTerms && <IndustrialLandDecision detail={land} type={listing.askingTerms.type} city={listing.city}
              availability={listing.verification?.availability} onDraft={draftQuestions} />}
            {warehouse && listing.askingTerms && <WarehouseDecision terms={listing.askingTerms} warehouse={warehouse}
              availability={listing.verification?.availability} onDraft={draftQuestions} />}
            {(warehouse || land) && <SiteInspection kind={land ? 'plot' : 'warehouse'} onAsk={startQuestions} />}
          </div>
          <aside aria-label="Property decision and actions" className="min-w-0 space-y-3 lg:sticky lg:top-20">
            <div className="property-visit-summary space-y-2 rounded-md border border-line bg-white p-4">
              {listing.verification && <AvailabilityLabel value={listing.verification.availability} />}
              {listing.verification?.fact && <FactReviewLabel fact={listing.verification.fact} />}
              {(!listing.verification && listing.verified) && <p className="text-sm text-moss">Documents reviewed</p>}
              <p className="text-sm font-semibold">{listing.areaDisplay} advertised</p>
              {(land || warehouse) && <dl className="property-access grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-stone">Reported approach</dt><dd>{approach ? `${approach.value} ${approach.unit}` : 'Ask the lister'}</dd></div>
                <div><dt className="text-stone">Clear gate width</dt><dd>{gate ? `${gate.value} ${gate.unit}` : 'Ask the lister'}</dd></div>
              </dl>}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="market-primary" disabled={!hydrated} onClick={() => goEnquire()}>Plan a visit</button>
                <button type="button" className="market-secondary" disabled={!hydrated} onClick={event => startQuestions(undefined, event.currentTarget)}>Ask for details</button>
                <a href="#property-contact-box" className="market-link">Contact options</a>
              </div>
            </div>
            {listing.verification && canMatch && <ListingMatch listing={listing.id} />}
          </aside>
        </div>

        {/* 2. KEY FACTS STRIP (Price, Area, Zone Type, Road Width, Listing Type) */}
        <section 
          id="key-facts-strip"
          className="mt-6 bg-white rounded-sm border border-line p-5 lg:p-6 shadow-xs"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 divide-y sm:divide-y-0 sm:divide-x divide-line">
            
            {/* Price */}
            <div className="pt-2 sm:pt-0 sm:px-4 first:pl-0">
              <span className="text-[11px] uppercase font-bold text-stone font-tabular tracking-wider block">
                {listingTransactionLabel(listing.listingType)} asking terms
              </span>
              <div className="text-2xl font-black text-graphite font-tabular mt-0.5">
                {listing.priceDisplay}
              </div>
              <div className="text-xs text-stone font-tabular">
                {listing.pricePerUnit}
              </div>
            </div>

            {/* Area */}
            <div className="pt-4 sm:pt-0 sm:px-4">
              <span className="text-[11px] uppercase font-bold text-stone font-tabular tracking-wider block">
                Reported area
              </span>
              <div className="text-2xl font-black text-graphite font-tabular mt-0.5">
                {listing.areaDisplay}
              </div>
            </div>

            {!listing.industrialPlot && <>
            {/* Zone Type */}
            <div className="pt-4 sm:pt-0 sm:px-4">
              <span className="text-[11px] uppercase font-bold text-stone font-tabular tracking-wider block">
                Zoning Classification
              </span>
              <div className="text-base font-bold text-graphite mt-1 leading-snug">
                {listing.zoneType}
              </div>
            </div>

            {/* Road Width */}
            <div className="pt-4 sm:pt-0 sm:px-4">
              <span className="text-[11px] uppercase font-bold text-stone font-tabular tracking-wider block">
                Road Frontage & Width
              </span>
              <div className="text-base font-bold text-graphite mt-1 leading-snug">
                {listing.roadWidth}
              </div>
              <div className="text-xs text-stone font-tabular">
                {listing.frontage}
              </div>
            </div>

            {/* FAR / FSI */}
            <div className="pt-4 sm:pt-0 sm:px-4">
              <span className="text-[11px] uppercase font-bold text-stone font-tabular tracking-wider block">
                Floor Area Ratio (FAR)
              </span>
              <div className="text-xl font-extrabold text-graphite font-tabular mt-0.5">
                {listing.farFsi || 'Not provided'}
              </div>
            </div>
            </>}

          </div>
        </section>

        {/* 2-Column Main Body: Details & AI Insights vs Contact & Enquiry */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* LEFT 2 COLUMNS: AI Area Insight, Legal Verification Checklist, Description */}
          <div className="min-w-0 lg:col-span-2 space-y-5">
            
            {!listing.industrialPlot && <><ListingHighlights listing={listing} /><ListingSpecs listing={listing} /></>}
            <ListingLocationMap listing={listing} />

            {/* 3. AI AREA INSIGHT CARD (Visually distinct with Signal Lime tag) */}
            {!listing.industrialPlot && <div
              id="ai-area-insight-card"
              className="paint-graphite text-ivory rounded-md border border-ink-2 p-6 shadow-md relative overflow-hidden"
            >
              {/* Lime Highlight Accent Line */}
              <div className="absolute top-0 left-0 right-0 h-1 paint-signal" />

              <div className="flex items-center justify-between pb-4 border-b border-ink-4">
                <div className="flex items-center gap-2">
                  {/* Signal Lime Tag - Prompt: "Signal Lime used ONLY for AI-related tags/CTAs/match-scores" */}
                  <span className="paint-signal text-graphite font-bold text-[11px] px-2.5 py-1 rounded-[3px] border border-graphite font-tabular uppercase tracking-wider flex items-center gap-1 shadow-xs">
                    <Sparkles className="w-3.5 h-3.5 text-graphite" />
                    <span>AI summary</span>
                  </span>
                </div>
                <span className="text-xs text-mist font-tabular">
                  Based on the details provided
                </span>
              </div>

              {/* AI Description */}
              <div className="mt-4">
                <h3 className="font-serif-headline text-lg font-bold text-ivory mb-2">
                  About this land
                </h3>
                <div
                  style={{
                    maxHeight: descOpen ? '600px' : '5.6em',
                    overflow: 'hidden',
                    transition: 'max-height 220ms cubic-bezier(0.23,1,0.32,1)',
                  }}
                >
                  <p className="text-xs sm:text-sm text-line leading-relaxed">
                    {listing.aiDescription}
                  </p>
                </div>
                {listing.aiDescription.length > 260 && (
                  <button type="button" onClick={() => setDescOpen((v) => !v)} className="mt-2 text-xs font-semibold text-signal hover:underline">
                    {descOpen ? 'Show less' : 'Read more →'}
                  </button>
                )}
              </div>

              {/* Connectivity Grid */}
              <div className="mt-6 pt-4 border-t border-ink-4">
                <h4 className="text-xs uppercase font-bold text-signal tracking-wider font-tabular mb-3">
                  Nearby connectivity
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-ink-3 p-3 rounded-sm border border-ink-2">
                    <span className="text-mist block text-[11px] uppercase">Highway</span>
                    <span className="font-semibold text-ivory">{listing.connectivity.highway || 'Not provided'}</span>
                  </div>
                  <div className="bg-ink-3 p-3 rounded-sm border border-ink-2">
                    <span className="text-mist block text-[11px] uppercase">Expressway</span>
                    <span className="font-semibold text-ivory">{listing.connectivity.expresswayDistance || 'Not provided'}</span>
                  </div>
                  <div className="bg-ink-3 p-3 rounded-sm border border-ink-2">
                    <span className="text-mist block text-[11px] uppercase">Rail / port distance</span>
                    <span className="font-semibold text-ivory">{listing.connectivity.portOrRailDistance || 'Not provided'}</span>
                  </div>
                  <div className="bg-ink-3 p-3 rounded-sm border border-ink-2">
                    <span className="text-mist block text-[11px] uppercase">Airport</span>
                    <span className="font-semibold text-ivory">{listing.connectivity.airportDistance || 'Not provided'}</span>
                  </div>
                </div>
              </div>

              {/* Nearby Industrial Clusters */}
              <div className="mt-5 pt-4 border-t border-ink-4">
                <h4 className="text-xs uppercase font-bold text-signal tracking-wider font-tabular mb-2">
                  Nearby areas within 10 km
                </h4>
                <div className="flex flex-wrap gap-2">
                  {listing.nearbyClusters.map((cluster, i) => (
                    <span 
                      key={i} 
                      className="bg-ink-3 text-ivory text-xs px-2.5 py-1 rounded-[3px] border border-ink-2 font-tabular"
                    >
                      {cluster}
                    </span>
                  ))}
                </div>
              </div>

              {listing.priceHistory.length >= 2 && (
              <div className="mt-5 pt-4 border-t border-ink-4">
                <div className="flex items-center justify-between mb-2 text-xs font-tabular">
                  <span className="text-mist uppercase tracking-wider text-[11px]">
                    Historical Price Trend (₹ Cr / Acre)
                  </span>
                  <span className="text-signal font-semibold">
                    {(((listing.priceHistory[listing.priceHistory.length - 1].pricePerAcre / listing.priceHistory[0].pricePerAcre) - 1) * 100).toFixed(1)}% over {listing.priceHistory.length} years
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-center font-tabular">
                  {listing.priceHistory.map((item) => (
                    <div key={item.year} className="bg-ink-3 p-2 rounded-[3px] border border-ink-2">
                      <span className="text-[11px] text-mist block">{item.year}</span>
                      <span className="font-bold text-xs text-ivory">₹ {item.pricePerAcre.toFixed(2)} Cr</span>
                    </div>
                  ))}
                </div>
              </div>
              )}
            </div>}

            {/* 4. TRUST & VERIFICATION PANEL (only when documents are collected) */}
            {!listing.industrialPlot && features.collectDocuments && listing.documents.length > 0 && (
            <div 
              id="trust-verification-panel"
              className="bg-white rounded-md border border-line p-6 shadow-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-line">
                <div>
                  <div className="flex items-center gap-2 text-moss text-xs font-bold uppercase tracking-wider font-tabular">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Documents shared by the seller</span>
                  </div>
                  <h3 className="font-serif-headline text-2xl font-bold text-graphite mt-0.5">
                    Document checklist
                  </h3>
                </div>
                <span className="text-xs text-moss bg-ivory px-3 py-1 rounded-sm border border-line font-tabular font-bold w-fit">
                  {listing.documents.filter((doc) => doc.status === 'verified').length} of {listing.documents.length} reviewed
                </span>
              </div>

              {/* Expandable Document Checklist */}
              <div className="mt-4 divide-y divide-line">
                {listing.documents.map((doc) => {
                  const isExpanded = expandedDocId === doc.id;

                  return (
                    <div key={doc.id} className="py-3.5 transition-all">
                      <button
                        type="button"
                        onClick={() => setExpandedDocId(isExpanded ? null : doc.id)}
                        className="w-full flex items-center justify-between text-left cursor-pointer group"
                      >
                        <div className="flex items-start gap-3">
                          {/* Animated Status Icon */}
                          <div 
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-all duration-300 ${
                              isExpanded 
                                ? 'paint-moss text-ivory scale-110' 
                                : 'bg-sand text-moss group-hover:paint-moss group-hover:text-ivory'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </div>

                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="font-semibold text-sm text-graphite group-hover:text-clay transition-colors">
                                {doc.name}
                              </h4>
                              <span className="paint-moss text-ivory text-[11px] font-bold px-1.5 py-0.2 rounded-[2px] font-tabular">
                                {doc.status === 'verified' ? 'Reviewed' : doc.status === 'action_required' ? 'Clarification requested' : 'Awaiting review'}
                              </span>
                            </div>
                            <span className="text-xs text-stone font-tabular">
                              {doc.category}{doc.status === 'verified' && doc.verifiedDate && ` · Reviewed on ${doc.verifiedDate}`}
                            </span>
                          </div>
                        </div>

                        <div className="p-1 text-stone group-hover:text-graphite">
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </div>
                      </button>

                      {/* Expandable Details Container */}
                      {isExpanded && (
                        <div className="mt-3 pl-9 pr-2 space-y-2 text-xs text-stone animate-in fade-in duration-200">
                          <p className="bg-ivory p-3 rounded-sm border border-line leading-relaxed text-graphite">
                            {doc.description}
                          </p>
                          <div className="flex items-center justify-between text-[11px] font-tabular text-stone pt-1">
                            <span><T k="listing.document-scope">Document status applies to the submission.</T></span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            )}
          </div>

          {/* RIGHT COLUMN: Contact Section & Enquiry Form */}
          <div className="min-w-0 space-y-4">
            <button type="button" disabled={!hydrated} onClick={() => goEnquire(true)} className="market-secondary w-full">Request a callback</button>

            {/* 5. CONTACT SECTION (Masked vs Unlocked) */}
            <div 
              id="property-contact-box"
              className="bg-white rounded-md border border-line p-6 shadow-xs"
            >
              <div className="flex items-center justify-between pb-3 border-b border-line">
                <span className="text-xs font-bold text-trust uppercase tracking-wider font-tabular">
                  Owner / Mandated Broker
                </span>
                <span className="bg-sand text-graphite text-[11px] font-bold px-2 py-0.5 rounded-[2px] font-tabular">
                  {listing.ownerType}
                </span>
              </div>

              {isContactUnlocked ? (
                /* Unlocked State */
                <div className="mt-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs text-moss font-bold font-tabular">
                    <Unlock className="w-4 h-4" />
                    <span>Direct Access Unlocked</span>
                  </div>

                  <div>
                    <h4 className="font-serif-headline text-lg font-bold text-graphite">
                      {contact?.name ?? listing.ownerFullName}
                    </h4>
                    <p className="text-xs text-stone">
                      Official listing representative
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 text-xs font-tabular">
                    <div className="flex items-center gap-2 p-2 bg-ivory rounded-sm border border-line">
                      <Phone className="w-4 h-4 text-clay" />
                      <a href={`tel:${contact?.phone ?? listing.ownerPhone}`} className="font-bold text-graphite hover:underline">
                        {contact?.phone ?? listing.ownerPhone}
                      </a>
                    </div>
                    {contactDigits && <a className="market-link" target="_blank" rel="noreferrer"
                      href={`https://wa.me/${contactDigits.length === 10 ? '91' + contactDigits : contactDigits}?text=${encodeURIComponent(`Hi, I am interested in the listing: ${listing.title}`)}`}>
                      <T k="listing.bar.whatsapp">WhatsApp</T>
                    </a>}
                  </div>

                  {listing.brokerId && (
                    <button
                      onClick={() => onNavigate('broker_profile')}
                      className="w-full text-center text-xs text-clay font-semibold underline cursor-pointer pt-1"
                    >
                      View Broker Credentials & Full Portfolio →
                    </button>
                  )}
                </div>
              ) : (
                /* Masked State with Unlock Button */
                <div className="mt-4 space-y-4">
                  <div className="p-3 bg-ivory rounded-sm border border-line space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-stone">
                      <Lock className="w-3.5 h-3.5 text-clay" />
                      <span>Contact Representative:</span>
                    </div>
                    <div className="font-tabular text-sm font-bold text-graphite">
                      {listing.ownerMaskedName}
                    </div>
                    <div className="font-tabular text-xs text-stone">
                      Phone: {listing.ownerMaskedPhone}
                    </div>
                  </div>

                  {/* Mandated Button: Clicking opens login/signup modal */}
                  <button
                    id="unlock-contact-btn"
                    type="button"
                    disabled={!hydrated || unlocking}
                    onClick={() => onUnlockContact(listing)}
                    className="w-full paint-graphite hover:paint-clay text-ivory text-xs font-bold uppercase tracking-wider py-3 px-4 rounded-sm transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-sm font-tabular disabled:opacity-60"
                  >
                    <Lock className="w-3.5 h-3.5 text-signal" />
                    <span>{unlocking ? 'Unlocking…' : 'Unlock Contact Details'}</span>
                  </button>

                  <p className="text-[11px] text-stone text-center leading-tight">
                    Instant verification via Google or email. No registration fee.
                  </p>
                </div>
              )}
            </div>

            {listing.verification && <section aria-label="Property verification" className="space-y-3 rounded-md border border-line bg-white p-5">
              {listing.verification.fact && <FactReviewLabel fact={listing.verification.fact} />}
              <CheckAvailability listing={listing.id} request={buyerRequest}
                onDraft={() => draftQuestions('Is the property still available, and are the asking terms or access arrangements different?')} />
              <a className="text-sm font-semibold text-clay underline" href={`/report?property_id=${listing.id}`}><T k="availability.report">Report an availability, price or detail issue</T></a>
            </section>}
            <VisitRequestForm key={draft?.key ?? 'request'} listing={listing} type={requestType} setType={setRequestType}
              submit={onSubmitEnquiry} warehouse={warehouse} initialNote={draft?.note} discardDraft={draft?.guided || draft?.note ? discardQuestions : undefined}
              accountId={accountId} suggestionKey={draft?.request} recoverySlug={listing.slug}
              recipient={listing.brokerId ? 'the agency teammate handling this request' : listing.ownerMaskedName || undefined} startGuided={draft?.guided}
              questionContext={{ kind: land || listing.industrialPlot ? 'land' : listing.category === 'Warehousing' ? 'warehouse' : 'other',
                warehouse: warehouse?.facts, land: land?.facts, availability: listing.verification?.availability,
                review: listing.verification?.fact, suggested: draft?.suggested }} />
          </div>

        </div>

        {/* 7. SIMILAR LISTINGS CAROUSEL */}
        <section className="mt-16 pt-8 border-t border-line">
          <div className="flex items-center justify-between mb-6">
            <div>
              <span className="text-xs font-bold text-trust uppercase tracking-wider font-tabular">
                You may also like
              </span>
              <h3 className="font-serif-headline text-2xl font-bold text-graphite mt-0.5">
                Similar listings in {listing.city} and nearby
              </h3>
            </div>
            <button
              onClick={() => onNavigate('search')}
              className="text-xs font-semibold text-graphite hover:text-clay flex items-center gap-1 cursor-pointer font-tabular"
            >
              <span>Explore All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {similarListings.map((plot) => (
              <Link href={'/listing/' + plot.slug}
                key={plot.id}
                className="bg-white rounded-sm border border-line hover:border-graphite p-4 transition-all cursor-pointer group shadow-xs hover:shadow-md"
              >
                <div className="h-32 rounded-[3px] overflow-hidden mb-3">
                  <ListingPhoto src={plot.realImageUrl} sizes="(min-width: 768px) 32vw, 100vw" className="h-full" />
                </div>

                <div className="text-xs text-stone font-tabular">
                  {plot.city} • {plot.microMarket}
                </div>
                <h4 className="font-serif-headline text-base font-bold text-graphite group-hover:text-clay transition-colors mt-1 line-clamp-2">
                  {plot.title}
                </h4>

                <div className="mt-3 pt-2 border-t border-line flex items-center justify-between">
                  <span className="text-base font-bold text-graphite font-tabular">
                    {plot.priceDisplay}
                  </span>
                  <span className="text-xs font-semibold text-clay flex items-center gap-0.5">
                    View Dossier →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

      </div>

      {photoOpen && <MarketDialog title="Listing photography" onDismiss={() => setPhotoOpen(false)} className="fixed inset-0 m-auto max-h-[95dvh] w-[calc(100%-1rem)] max-w-6xl overflow-auto p-3 sm:p-5">
        <div onKeyDown={galleryKeys} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">{listing.title}</h2>
            <button autoFocus type="button" className="market-secondary" onClick={() => setPhotoOpen(false)}>Close photos</button></div>
          <div {...gallerySwipe}>
            <ListingPhoto src={galleryList[activePhotoIndex]} alt={`${listing.title} site photo ${activePhotoIndex + 1}`} sizes="95vw" eager className="aspect-[1.35] max-h-[68dvh] sm:aspect-[1.9]" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="market-secondary" disabled={galleryList.length < 2} onClick={() => changePhoto(-1)}>Previous photo</button>
            <span role="status">Photo {activePhotoIndex + 1} of {galleryList.length}</span>
            <button type="button" className="market-secondary" disabled={galleryList.length < 2} onClick={() => changePhoto(1)}>Next photo</button>
          </div>
        </div>
      </MarketDialog>}
      <MobileActionBar
        listing={listing}
        unlocked={isContactUnlocked}
        phone={contact?.phone}
        unlocking={unlocking}
        onUnlock={() => onUnlockContact(listing)}
        onEnquire={() => goEnquire()}
      />
    </div>
  );
};

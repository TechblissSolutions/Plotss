'use client';
import React from 'react';
import Link from 'next/link';
import { ScreenId } from '../types';
import { useData } from '../data/DataProvider';
import { AbstractPlotVisual } from '../components/AbstractPlotVisual';
import {
  ShieldCheck,
  ArrowLeft,
} from 'lucide-react';

interface BrokerProfileScreenProps {
  brokerId?: string;
  onNavigate: (screen: ScreenId, slug?: string) => void;
}

export const BrokerProfileScreen: React.FC<BrokerProfileScreenProps> = ({
  brokerId = 'brk-01',
  onNavigate,
}) => {
  const { listings: ALL_LISTINGS, brokers: ALL_BROKERS } = useData();
  const broker = ALL_BROKERS.find(b => b.id === brokerId);
  if (!broker) return <main className="mx-auto max-w-3xl p-8">
    <h1 className="font-serif-headline text-xl font-bold">Broker profile unavailable</h1>
    <button type="button" onClick={() => onNavigate('search')} className="mt-4 text-clay underline">Back to Marketplace</button>
  </main>;
  const brokerListings = ALL_LISTINGS.filter(l => l.brokerId === broker.id);

  return (
    <div id="broker-profile-page" className="min-h-screen bg-ivory text-graphite pb-24">
      
      {/* Top Breadcrumb */}
      <div className="bg-white border-b border-line py-3">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between text-xs font-tabular">
          <button
            onClick={() => onNavigate('search')}
            className="text-stone hover:text-graphite flex items-center gap-1 cursor-pointer font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Marketplace</span>
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
        
        {/* 1. HEADER (Photo, name, license/RERA number, verified badge (moss green), experience years, deals closed count) */}
        <section className="bg-white rounded-md border border-line p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            
            {/* Broker Avatar & Bio */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              <div className="relative">
                {broker.photoUrl && (
                  // Broker photos can be imported from external hosts.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={broker.photoUrl} alt={broker.name} referrerPolicy="no-referrer"
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-sm object-cover border-2 border-graphite shadow-sm" />
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-serif-headline text-2xl sm:text-3xl font-extrabold text-graphite">
                    {broker.name}
                  </h1>

                  <span className="paint-moss text-ivory text-xs font-bold px-2.5 py-0.5 rounded-[3px] font-tabular flex items-center gap-1 shadow-2xs">
                    <ShieldCheck className="w-3.5 h-3.5 text-signal" />
                    <span>VERIFIED BROKER</span>
                  </span>
                </div>

                <p className="text-sm font-semibold text-clay">
                  {broker.firmName}
                </p>

                <div className="flex flex-wrap items-center gap-3 text-xs text-stone font-tabular pt-1">
                  {broker.reraNumber && <span className="bg-ivory px-2 py-0.5 rounded border border-line font-bold text-graphite">
                    RERA: {broker.reraNumber}
                  </span>}
                  {broker.cities.length > 0 && <span>{broker.cities.join(', ')}</span>}
                </div>
                {broker.bio && <p className="text-sm text-stone">{broker.bio}</p>}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col items-start md:items-end justify-between gap-4 pt-4 md:pt-0 border-t md:border-t-0 border-line">
              {broker.yearsActive > 0 && <p className="text-sm font-semibold">{broker.yearsActive} years of experience</p>}
              {brokerListings.length > 0 && <a href="#broker-listings"
                className="w-full sm:w-auto paint-graphite hover:paint-clay text-ivory text-xs font-bold uppercase tracking-wider px-6 py-2.5 rounded-sm">
                Choose a listing to enquire
              </a>}
            </div>

          </div>

          {/* 2. SPECIALIZATION TAGS */}
          {broker.specializations.length > 0 && <div className="mt-6 pt-5 border-t border-line flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-stone uppercase font-tabular tracking-wider mr-2">
              Domain Specializations:
            </span>
            {broker.specializations.map((spec, i) => (
              <span
                key={i}
                className="bg-ivory text-graphite text-xs font-semibold px-3 py-1 rounded-[3px] border border-line font-tabular"
              >
                {spec}
              </span>
            ))}
          </div>}
        </section>

        {/* 3. ACTIVE LISTINGS GRID (Using the same card design) */}
        <section id="broker-listings" className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-line">
            <div>
              <h2 className="font-serif-headline text-2xl font-bold text-graphite">
                Available listings ({brokerListings.length})
              </h2>
            </div>
          </div>

          {brokerListings.length === 0 && <p className="text-sm text-stone">No available listings.</p>}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {brokerListings.map((plot) => (
              <Link
                key={plot.id}
                href={`/listing/${plot.slug}`}
                className="group bg-white rounded-sm border border-line hover:border-graphite transition-[border-color,box-shadow] overflow-hidden flex flex-col cursor-pointer shadow-xs hover:shadow-md"
              >
                <div className="relative">
                  <AbstractPlotVisual
                    variant="card"
                    geometryType={plot.plotGeometryType}
                    areaDisplay={plot.areaDisplay}
                    roadWidth={plot.roadWidth}
                    aiScore={plot.aiMatchScore}
                  />

                  {plot.verified && (
                    <div className="absolute top-2.5 left-2.5 paint-moss text-ivory text-[11px] font-semibold px-2 py-0.5 rounded-[3px] border border-moss flex items-center gap-1 font-tabular">
                      <ShieldCheck className="w-3 h-3 text-signal" />
                      <span>TITLE VERIFIED</span>
                    </div>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="text-xs text-stone font-tabular">
                      {plot.city} • {plot.microMarket}
                    </div>
                    <h3 className="font-serif-headline text-base font-bold text-graphite group-hover:text-clay transition-colors line-clamp-2 mt-0.5">
                      {plot.title}
                    </h3>
                  </div>

                  <div className="pt-2 border-t border-line flex items-center justify-between font-tabular">
                    <div>
                      <div className="text-lg font-black text-graphite">
                        {plot.priceDisplay}
                      </div>
                      <div className="text-[11px] text-stone">
                        {plot.areaDisplay}
                      </div>
                    </div>

                    <span className="text-xs font-semibold text-clay underline">
                      Inspect Dossier →
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

      </div>
    </div>
  );
};

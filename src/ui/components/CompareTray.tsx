'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Listing } from '../types';
import { X, ArrowRight, ShieldCheck } from 'lucide-react';
import { askingLabel, listingTransactionLabel } from '@/lib/marketplace';
import { readComparisonWarehouses } from '@/app/(site)/warehouse-actions';
import { isWarehouseRental, type WarehouseDetails } from '@/lib/warehouse';
import { WarehouseCosts, WarehouseFitInputs, WarehouseFitResult } from './WarehouseDecision';
import { readComparisonAvailability, readComparisonIndustrialLand } from '@/app/(site)/industrial-land-actions';
import { emptyLandCriteria, landAreaLabel, type LandDetail } from '@/lib/industrial-land';
import type { AskingTerms } from '@/lib/marketplace';
import { IndustrialLandFit, IndustrialLandFitInputs, IndustrialLandSummary } from './IndustrialLandDecision';
import { AvailabilityLabel, FactReviewLabel } from './PropertyVerification';
import { T } from '@/ui/content';
import { MarketDialog } from './MarketDialog';
import { ListingPhoto } from './ListingPhoto';

interface CompareTrayProps {
  selectedPlots: Listing[];
  onRemovePlot: (plotId: string) => void;
  onClearAll: () => void;
  onSelectForDetail: (slug: string) => void;
  bay04?: boolean;
}

export const CompareTray: React.FC<CompareTrayProps> = ({
  selectedPlots,
  onRemovePlot,
  onClearAll,
  onSelectForDetail,
  bay04 = false,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [minArea, setArea] = useState('');
  const [maxMonthly, setMonthly] = useState('');
  const [loaded, setLoaded] = useState<{ key: string; records: Record<string, WarehouseDetails> }>();
  const [landCriteria, setLandCriteria] = useState(emptyLandCriteria);
  const [landResponse, setLandResponse] = useState<{ key: string; records: Record<string, LandDetail & { terms: AskingTerms }> }>();
  const landIds = selectedPlots.filter((plot) => plot.industrialPlot).map((plot) => plot.id).join(',');
  const warehouseIds = selectedPlots.filter((plot) => isWarehouseRental(plot.category, plot.listingType)).map((plot) => plot.id).join(',');
  const checkedIds = selectedPlots.filter((p) => p.industrialPlot || isWarehouseRental(p.category, p.listingType)).map((p) => p.id).join(',');
  const [availability, setAvailability] = useState<{ key: string; data: Awaited<ReturnType<typeof readComparisonAvailability>> }>();
  useEffect(() => {
    if (!isModalOpen || !checkedIds) return;
    let active = true;
    void readComparisonAvailability(checkedIds.split(',')).then(
      (data) => { if (active) setAvailability({ key: checkedIds, data }); },
      () => { if (active) setAvailability({ key: checkedIds, data: null }); },
    );
    return () => { active = false; };
  }, [isModalOpen, checkedIds]);
  const currentAvailability = availability?.key === checkedIds ? availability.data : null;
  const unavailable = (p: Listing) => Boolean(currentAvailability && (p.industrialPlot || isWarehouseRental(p.category, p.listingType)) &&
    !currentAvailability.eligible.includes(p.id));
  useEffect(() => {
    if (!isModalOpen || !warehouseIds) return;
    let active = true;
    void readComparisonWarehouses(warehouseIds.split(',')).then(
      (records) => { if (active) setLoaded({ key: warehouseIds, records }); },
      () => { if (active) setLoaded({ key: warehouseIds, records: {} }); },
    );
    return () => { active = false; };
  }, [isModalOpen, warehouseIds]);
  useEffect(() => {
    if (!isModalOpen || !landIds) return;
    let active = true;
    void readComparisonIndustrialLand(landIds.split(',')).then(
      (records) => { if (active) setLandResponse({ key: landIds, records }); },
      () => { if (active) setLandResponse({ key: landIds, records: {} }); },
    );
    return () => { active = false; };
  }, [isModalOpen, landIds]);
  const landRecords = landResponse?.key === landIds ? landResponse.records : undefined;

  if (selectedPlots.length === 0) return null;
  const allIndustrialLand = selectedPlots.every((plot) => plot.industrialPlot);

  return (
    <>
      {/* Sticky Bottom Compare Tray */}
      <aside 
        id="sticky-compare-tray"
        aria-label="Listing comparison tray"
        className="fixed bottom-4 left-1/2 z-40 grid w-[95%] max-w-4xl -translate-x-1/2 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-line bg-white p-2 text-graphite shadow-card sm:gap-4 sm:p-3"
      >
        <div className="flex items-center gap-3 sm:gap-4 overflow-x-auto py-1">
          <div className="hidden sm:flex flex-col shrink-0">
            <span className="text-sm font-bold tracking-tight">
              Listing comparison
            </span>
            <span className="text-sm text-stone">
              {selectedPlots.length} of 3 selected
            </span>
          </div>

          {/* Thumbnails */}
          <div className="flex items-center gap-2">
            {selectedPlots.map((plot) => (
              <div
                key={plot.id}
                className="relative flex min-h-11 shrink-0 items-center gap-1.5 rounded-sm border border-line bg-ivory pl-2"
              >
                <ListingPhoto src={plot.realImageUrl} sizes="40px" className="hidden h-7 w-10 shrink-0 rounded-sm sm:block" />
                <div className="flex flex-col text-left">
                  <span className="text-sm font-bold font-tabular leading-tight">
                    {plot.priceDisplay}
                  </span>
                  <span className="max-w-[110px] truncate text-xs text-stone">
                    {plot.city} • {plot.areaDisplay}
                  </span>
                </div>
                <button
                  onClick={() => onRemovePlot(plot.id)}
                  className="market-icon"
                  aria-label={`Remove ${plot.title} from comparison`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}

            {selectedPlots.length < 3 && (
              <div className="hidden items-center justify-center rounded-sm border border-dashed border-line px-3 py-2 text-xs text-stone md:flex">
                + Select {3 - selectedPlots.length} more to compare
              </div>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            id="clear-compare-tray-btn"
            onClick={onClearAll}
            className="market-link px-1"
          >
            Clear
          </button>
          <button
            id="open-compare-modal-btn"
            onClick={() => setIsModalOpen(true)}
            disabled={selectedPlots.length < 2}
            className="market-primary px-2.5 sm:px-3.5"
          >
            <span>Compare Now ({selectedPlots.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        {selectedPlots.length === 3 && <p className="col-span-2 px-1 text-xs text-stone" role="status">Three listings selected. Remove one to compare another.</p>}
      </aside>

      {/* Full Comparison Matrix Modal */}
      {isModalOpen && (
        <MarketDialog title="Compare listings" id="compare-modal-dialog" onDismiss={() => setIsModalOpen(false)}
          className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-5xl overflow-y-auto p-3 sm:p-6">
            <div className="flex items-start justify-between pb-4 border-b border-line">
              <div>
                <h2 id="comparison-heading" className="market-heading">
                  Compare listings
                </h2>
              </div>
              <button
                id="close-compare-modal-btn"
                aria-label="Close comparison"
                onClick={() => setIsModalOpen(false)}
                className="market-icon"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {warehouseIds && <div className="mt-4"><WarehouseFitInputs {...{ minArea, maxMonthly, setArea, setMonthly }} /></div>}
            {landIds && <div className="mt-4"><IndustrialLandFitInputs criteria={landCriteria} onChange={setLandCriteria} /></div>}
            {/* Comparison Table */}
            <p className="mt-3 text-sm text-stone md:hidden">Scroll sideways to compare all selected listings.</p>
            <div className="mt-3 max-h-[58dvh] max-w-full overflow-auto" tabIndex={0} role="region" aria-label="Comparison table">
              <table className="corridor-compare w-full min-w-[34rem] table-fixed border-separate border-spacing-0 text-left">
                <colgroup><col style={{ width: '7rem' }} />{selectedPlots.map(plot => <col key={plot.id} />)}</colgroup>
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="border-b border-line">
                    <th scope="col" className="bg-sand p-3 text-sm font-semibold text-stone">
                      Property fact
                    </th>
                    {selectedPlots.map((plot) => {
                      const land = landRecords?.[plot.id];
                      const terms = land?.terms ?? (loaded?.key === warehouseIds ? loaded.records[plot.id]?.terms : undefined);
                      return <th key={plot.id} scope="col" className="p-3 align-top">
                        <ListingPhoto src={plot.realImageUrl} sizes="200px" className="mb-2 hidden h-16 rounded-sm md:block" />
                        <h3 className="font-serif-headline text-base font-bold text-graphite line-clamp-2">
                          {plot.title}
                        </h3>
                        <div className="text-sm font-bold text-clay font-tabular mt-1">
                          {unavailable(plot) ? 'Unavailable' : `${listingTransactionLabel(plot.listingType)} · ${terms ? askingLabel(terms) : plot.priceDisplay}`}
                        </div>
                        <div className="text-xs text-stone font-tabular">
                          {plot.pricePerUnit}
                        </div>
                        {!unavailable(plot) && <Link href={`/listing/${plot.slug}?ask=details#enquiry-schedule-form`} onClick={() => setIsModalOpen(false)} className="market-link mt-2">Ask about {plot.title}</Link>}
                      </th>;
                    })}
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-line">
                  {checkedIds && <tr>
                    <th scope="row" className="bg-sand p-3 text-left"><T k="compare.availability">Availability and area review</T></th>
                    {selectedPlots.map((p) => {
                      const current = currentAvailability?.verification[p.id];
                      return <td key={p.id} className="p-3 align-top">{current ? <>
                        <AvailabilityLabel value={current.availability} />
                        {current.fact && <FactReviewLabel fact={current.fact} />}
                      </> : unavailable(p) ? 'Unavailable' : '—'}</td>;
                    })}
                  </tr>}
                  {warehouseIds && <tr>
                    <th scope="row" className="bg-sand p-3 text-left align-top">Warehouse details</th>
                    {selectedPlots.map((p) => {
                      const warehouse = loaded?.key === warehouseIds ? loaded.records[p.id] : undefined;
                      if (unavailable(p) || !isWarehouseRental(p.category, p.listingType) || !p.askingTerms) return <td key={p.id} className="p-3 align-top">—</td>;
                      if (!warehouse) return <td key={p.id} className="p-3 align-top">{loaded?.key === warehouseIds ? 'Needs confirmation' : 'Loading warehouse details…'}</td>;
                      const { facts } = warehouse;
                      const terms = warehouse.terms ?? p.askingTerms;
                      return <td key={p.id} className="min-w-56 space-y-2 p-3 align-top">
                        <p>Usable covered area: {facts.usable ? `${facts.usable.value} ${facts.usable.unit === 'sqft' ? 'sq ft' : 'sq m'}` : 'Needs confirmation'}</p>
                        <p>Billed area: {terms.chargeable_sqft?.toLocaleString('en-IN') ?? 'Needs confirmation'}{terms.chargeable_sqft != null && ' sq ft'}</p>
                        <p>Truck access: {facts.vehicles?.join(', ') || 'Needs confirmation'}</p>
                        <WarehouseCosts terms={terms} facts={facts} />
                        <WarehouseFitResult terms={terms} facts={facts} {...{ minArea, maxMonthly }} />
                      </td>;
                    })}
                  </tr>}
                  {landIds && <tr>
                    <th scope="row" className="bg-sand p-3 text-left align-top">Industrial plot details</th>
                    {selectedPlots.map((plot) => {
                      const detail = unavailable(plot) ? undefined : landRecords?.[plot.id];
                      return <td key={plot.id} className="min-w-56 space-y-2 p-3 align-top">{detail ? <>
                        <IndustrialLandSummary facts={detail.facts} type={detail.terms.type} />
                        <IndustrialLandFit facts={detail.facts} type={detail.terms.type} criteria={landCriteria} />
                      </> : plot.industrialPlot ? landRecords ? 'Needs confirmation' : 'Loading plot details…' : '—'}</td>;
                    })}
                  </tr>}
                  {!allIndustrialLand && <>
                  {/* Area & Frontage */}
                  <tr>
                    <th scope="row" className="p-3 text-left font-semibold text-stone bg-sand">Area & Dimensions</th>
                    {selectedPlots.map((p) => (
                      <td key={p.id} className="p-3 font-tabular">
                        <div className="font-bold text-graphite">{landRecords?.[p.id] ? landAreaLabel(landRecords[p.id].facts.offered) : p.areaDisplay}</div>
                        <div className="text-stone">{p.frontage}</div>
                      </td>
                    ))}
                  </tr>

                  {/* Road Width & Ingress */}
                  <tr>
                    <th scope="row" className="p-3 text-left font-semibold text-stone bg-sand">Road Width</th>
                    {selectedPlots.map((p) => (
                      <td key={p.id} className="p-3 font-medium text-graphite">
                        {p.industrialPlot ? 'See industrial plot details' : p.roadWidth}
                      </td>
                    ))}
                  </tr>

                  {/* Zoning Classification */}
                  <tr>
                    <th scope="row" className="p-3 text-left font-semibold text-stone bg-sand">Zoning & Permissibility</th>
                    {selectedPlots.map((p) => (
                      <td key={p.id} className="p-3">{p.industrialPlot ? 'See reported use on the listing' : <>
                        <span className="inline-block paint-graphite text-ivory px-2 py-0.5 rounded-[3px] font-tabular font-medium text-[11px]">
                          {p.zoneType}
                        </span>
                        <div className="text-stone mt-1">FAR / FSI: {p.farFsi}</div></>}
                      </td>
                    ))}
                  </tr>

                  {/* Power Infrastructure */}
                  <tr>
                    <th scope="row" className="p-3 text-left font-semibold text-stone bg-sand">Power & Utilities</th>
                    {selectedPlots.map((p) => (
                      <td key={p.id} className="p-3">
                        <div className="font-semibold text-graphite">{p.powerSanction}</div>
                        <div className="text-stone">{p.waterAvailability}</div>
                      </td>
                    ))}
                  </tr>

                  {/* Price Valuation Delta */}
                  {!bay04 && <tr>
                    <th scope="row" className="p-3 text-left font-semibold text-stone bg-sand">Corridor Valuation</th>
                    {selectedPlots.map((p) => (
                      <td key={p.id} className="p-3">
                        <span className="font-semibold text-moss">{p.industrialPlot ? '—' : p.fairnessRating}</span>
                        <div className="text-stone">{p.fairnessDelta}</div>
                      </td>
                    ))}
                  </tr>}

                  {/* DGPS Survey & Documents */}
                  <tr>
                    <th scope="row" className="p-3 text-left font-semibold text-stone bg-sand">Document status</th>
                    {selectedPlots.map((p) => (
                      <td key={p.id} className="p-3">{p.industrialPlot ? 'See document information on the listing' : <>
                        <div className="flex items-center gap-1.5 text-moss font-bold">
                          <ShieldCheck className="w-4 h-4" />
                          <span>{p.verified ? 'Documents reviewed' : p.aiScreened ? 'AI-screened' : 'Listed'}</span>
                        </div>
                        <div className="text-stone mt-0.5">{p.documents.length} Due Diligence Docs</div></>}
                      </td>
                    ))}
                  </tr>

                  </>}
                  {/* Actions */}
                  <tr>
                    <td className="p-3 bg-sand"></td>
                    {selectedPlots.map((p) => (
                      <td key={p.id} className="p-3">
                        <button
                          disabled={unavailable(p)}
                          onClick={() => {
                            setIsModalOpen(false);
                            onSelectForDetail(p.slug);
                          }}
                          className="w-full paint-graphite hover:paint-clay text-ivory text-xs font-semibold py-2 px-3 rounded-sm transition-colors cursor-pointer"
                        >
                          View Full Dossier
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
        </MarketDialog>
      )}
    </>
  );
};

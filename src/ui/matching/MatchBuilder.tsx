"use client";

import type { FormEvent } from "react";
import { T } from "@/ui/content";
import { matchCriteria, type MatchCriterion, type MatchInput, type MatchLocation, type MatchSpec } from "@/lib/matching";

const field = "market-field";
export const matchButton = "market-secondary aria-pressed:border-trust aria-pressed:bg-sand";

const unitChoices: Record<string, [string, string][]> = {
  area: [["sqft", "sq ft"], ["sqm", "m²"], ["sqyd", "sq yd"], ["acre", "acres"], ["hectare", "hectares"]],
  distance: [["m", "m"], ["ft", "ft"]], budget: [["month", "INR/month"], ["year", "INR/year"]],
  once: [["once", "INR"]], power: [["kW", "kW"], ["kVA", "kVA"]], count: [["count", "docks"]],
  yes: [["yes", "Yes"]], date: [["date", "Date"]], tenure: [["tenure", "Tenure"]],
};

function RequirementField({ entry, spec, update }: {
  entry: typeof matchCriteria[number]; spec: MatchSpec; update: (key: MatchCriterion, value?: MatchInput) => void;
}) {
  const [key, label, , kind] = entry;
  const choices = unitChoices[kind === "budget" && spec.deal === "sale" ? "once" : kind];
  const initialUnit = kind === "area" && spec.kind === "land" ? "sqm" : choices[0][0];
  const input = spec.criteria[key];
  const value = input?.value ?? "";
  const unit = input?.unit ?? initialUnit;
  const change = (changes: Partial<MatchInput>) => update(key, {
    value: kind === "yes" ? "yes" : value, priority: "required", unit, ...input, ...changes,
  });
  return <fieldset className="space-y-2 rounded-sm border border-line p-3">
    <legend className="px-1 text-sm font-semibold">{label}</legend>
    <label className="block text-xs"><span className="sr-only">{label} priority</span>
      <select className={field} value={input?.priority ?? ""} onChange={(event) => {
        const priority = event.target.value;
        if (priority === "required" || priority === "preferred") change({ priority });
        else update(key);
      }}>
        <option value="">Unspecified</option><option value="required">Required</option><option value="preferred">Preferred</option>
      </select>
    </label>
    {input && kind !== "yes" && <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-28 flex-1 text-xs"><span className="sr-only">{label} value</span>
        {kind === "tenure" ? <select className={field} value={value} onChange={(event) => change({ value: event.target.value })} required>
          <option value="">Choose tenure</option><option>Freehold</option><option>Leasehold</option><option>Other</option>
        </select> : <input required className={field} inputMode={kind === "date" ? undefined : kind === "count" ? "numeric" : "decimal"}
          type={kind === "date" ? "date" : "text"} maxLength={22} placeholder={kind === "date" ? undefined : label}
          pattern={kind === "date" ? undefined : kind === "count" ? "[0-9]{1,4}" : "[0-9]{1,12}(\\.[0-9]{1,6})?"}
          value={value} onChange={(event) => change({ value: event.target.value })} />}
      </label>
      {choices.length > 1 ? <label className="text-xs"><span className="sr-only">{label} unit</span>
        <select className={field} value={unit} onChange={(event) => change({ unit: event.target.value })}>
          {choices.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
        </select></label> : ["once", "count"].includes(kind) && <span className="pb-2 text-xs text-stone">{choices[0][1]}</span>}
    </div>}
  </fieldset>;
}

export function MatchBuilder({ spec, name, setSpec, setName, locations, preview, save, canSave, disabled, previewed, atCapacity }: {
  spec: MatchSpec; name: string; setSpec: (value: MatchSpec) => void; setName: (value: string) => void;
  locations: MatchLocation[]; preview: () => void; save: () => void; canSave: boolean; disabled: boolean; previewed: boolean; atCapacity: boolean;
}) {
  const localities = [...new Set(locations.filter((loc) => spec.cities.includes(loc.slug)).flatMap((loc) => loc.localities))].sort();
  const update = (key: MatchCriterion, input?: MatchInput) => {
    const criteria = { ...spec.criteria };
    if (input) criteria[key] = input;
    else delete criteria[key];
    setSpec({ ...spec, criteria });
  };
  const changeOffer = (kind: MatchSpec["kind"], deal: MatchSpec["deal"]) => {
    const criteria = { ...spec.criteria };
    for (const [key, , scope, fieldType] of matchCriteria) {
      if ((scope === "land" && kind !== "land") || (scope === "ware" && kind !== "warehouse") ||
        (fieldType === "budget" && (spec.deal === "sale") !== (deal === "sale"))) delete criteria[key];
    }
    setSpec({ ...spec, kind, deal, criteria });
  };
  const show = (entry: typeof matchCriteria[number]) => <RequirementField key={entry[0]} entry={entry} spec={spec} update={update} />;
  const visible = matchCriteria.filter(([, , scope]) => scope === "both" || (scope === "ware" ? spec.kind === "warehouse" : spec.kind === "land"));
  const core = new Set<MatchCriterion>([spec.kind === "warehouse" ? "usable" : "contiguous", "costBudget", "approach"]);
  return <form className="rounded-md border border-line bg-white p-3 sm:p-4" onSubmit={(event: FormEvent) => { event.preventDefault(); if (!disabled) preview(); }}>
    <fieldset disabled={disabled} className="min-w-0 space-y-4">
    {canSave && <label className="block text-sm font-semibold"><T k="match.requirement-name">Requirement name</T>
      <input className={`${field} mt-1`} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} /></label>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-semibold"><T k="match.property-type">Property type</T>
        <select className={`${field} mt-1`} value={spec.kind} onChange={(event) => {
          const kind = event.target.value === "land" ? "land" : "warehouse";
          changeOffer(kind, kind === "warehouse" && spec.deal === "sale" ? "rent" : spec.deal);
        }}><option value="warehouse">Warehouse</option><option value="land">Industrial plot</option></select></label>
      <label className="text-sm font-semibold"><T k="match.transaction">Transaction</T>
        <select className={`${field} mt-1`} value={spec.deal} onChange={(event) => {
          const deal = event.target.value;
          if (deal === "rent" || deal === "lease" || deal === "sale") changeOffer(spec.kind, deal);
        }}>{spec.kind === "land" && <option value="sale">Sale</option>}<option value="rent">Rent</option><option value="lease">Lease</option></select></label>
    </div>
    <fieldset className="space-y-2"><legend className="font-semibold"><T k="match.locations">Cities</T></legend>
      <div className="flex flex-wrap gap-3">{locations.map((location) => <label key={location.slug} className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={spec.cities.includes(location.slug)} onChange={(event) => {
          const cities = event.target.checked ? [...spec.cities, location.slug] : spec.cities.filter((city) => city !== location.slug);
          setSpec({ ...spec, cities, localities: spec.localities.filter((locality) => locations.some((loc) => cities.includes(loc.slug) && loc.localities.includes(locality))) });
        }} />{location.name}</label>)}</div>
      {localities.length > 0 && <details><summary className="cursor-pointer text-sm"><T k="match.localities">Choose specific localities</T></summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">{localities.map((locality) => <label key={locality} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={spec.localities.includes(locality)} onChange={(event) => setSpec({ ...spec,
            localities: event.target.checked ? [...spec.localities, locality] : spec.localities.filter((name) => name !== locality),
          })} />{locality}</label>)}</div></details>}
    </fieldset>
    <div className="grid gap-3 sm:grid-cols-3">{visible.filter(([key]) => core.has(key)).map(show)}</div>
    <details open={visible.some(([key]) => !core.has(key) && spec.criteria[key]) || undefined}>
      <summary className="cursor-pointer font-semibold"><T k="match.more-criteria">More criteria</T></summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visible.filter(([key]) => !core.has(key)).map(show)}</div>
    </details>
    <div className="flex flex-wrap gap-2">
      <button className="market-primary" disabled={disabled || spec.cities.length === 0}>
        <T k="match.preview">Preview matching listings</T></button>
      {canSave && <button type="button" className={matchButton} disabled={disabled || atCapacity || !previewed || !name.trim()} onClick={save}>
        <T k="match.save">Save named requirement</T></button>}
    </div>
    {atCapacity && <p className="text-sm text-stone">You have 20 saved requirements. Remove one to save another.</p>}
    </fieldset>
  </form>;
}

// Fictional demonstration data. Nothing here describes a real property,
// price or company; it exists to show how the interface behaves.
import { img } from "./images";

export type PropertyType = "warehouse" | "land" | "building";
export type Transaction = "rent" | "buy";
export type LocationId = "jebel-ali" | "dubai-south" | "al-quoz" | "dubai-industrial-city" | "dubai-investment-park";

export const PROPERTY_TYPES: { id: PropertyType; label: string; plural: string }[] = [
  { id: "warehouse", label: "Warehouse", plural: "Warehouses" },
  { id: "land", label: "Industrial land", plural: "Industrial land" },
  { id: "building", label: "Industrial building", plural: "Industrial buildings" },
];

export type Location = {
  id: LocationId;
  name: string;
  image: string;
  character: string;
  bestFor: string;
  access: string;
  /** Position on the illustrative map, in a 100 x 70 viewBox. */
  x: number;
  y: number;
};

export const LOCATIONS: Location[] = [
  {
    id: "jebel-ali",
    name: "Jebel Ali",
    image: img.locJebelAli,
    character: "Port-side free zone, built around sea freight.",
    bestFor: "Import, export and regional distribution",
    access: "Jebel Ali Port · Sheikh Zayed Road (E11)",
    x: 21,
    y: 33,
  },
  {
    id: "dubai-south",
    name: "Dubai South",
    image: img.locDubaiSouth,
    character: "A planned logistics district beside Al Maktoum International.",
    bestFor: "Air cargo, e-commerce fulfilment",
    access: "Al Maktoum International · Emirates Road (E611)",
    x: 33,
    y: 55,
  },
  {
    id: "al-quoz",
    name: "Al Quoz",
    image: img.locAlQuoz,
    character: "Central, established and close to the city's customers.",
    bestFor: "Last-mile delivery, showrooms, light industry",
    access: "Sheikh Zayed Road (E11) · Al Khail Road (E44)",
    x: 70,
    y: 30,
  },
  {
    id: "dubai-industrial-city",
    name: "Dubai Industrial City",
    image: img.locDic,
    character: "Large plots zoned for manufacturing and heavy storage.",
    bestFor: "Manufacturing, bulk storage, build-to-suit",
    access: "Sheikh Mohammed Bin Zayed Road (E311)",
    x: 18,
    y: 58,
  },
  {
    id: "dubai-investment-park",
    name: "Dubai Investment Park",
    image: img.locDip,
    character: "A mixed business park with mid-size units and offices.",
    bestFor: "Mid-size warehousing with office space",
    access: "Sheikh Mohammed Bin Zayed Road (E311) · Expo Road",
    x: 44,
    y: 42,
  },
];

export type EvidenceLevel = "verified" | "partial" | "unconfirmed";

export type Listing = {
  id: string;
  name: string;
  type: PropertyType;
  transaction: Transaction;
  location: LocationId;
  image: string;
  /** Headline price as displayed. */
  price: string;
  pricingBasis: string;
  /** Total yearly cost in AED used by Smart Match (rent + known charges). */
  annualCost: number | null;
  areaSqFt: number;
  clearHeightM: number | null;
  docks: number | null;
  powerKva: number | null;
  availability: string;
  evidence: { level: EvidenceLevel; label: string };
};

export const LISTINGS: Listing[] = [
  {
    id: "marsa-unit-4",
    name: "Marsa Logistics Hub, Unit 4",
    type: "warehouse",
    transaction: "rent",
    location: "jebel-ali",
    image: img.prop1,
    price: "AED 42",
    pricingBasis: "per sq ft / year, excl. service charge",
    annualCost: 1_214_400,
    areaSqFt: 26_400,
    clearHeightM: 12,
    docks: 4,
    powerKva: 400,
    availability: "Available now",
    evidence: { level: "verified", label: "5 of 6 checks verified" },
  },
  {
    id: "sahel-dc",
    name: "Sahel Distribution Centre",
    type: "warehouse",
    transaction: "rent",
    location: "dubai-south",
    image: img.prop2,
    price: "AED 38",
    pricingBasis: "per sq ft / year, all-in quoted",
    annualCost: 1_824_000,
    areaSqFt: 48_000,
    clearHeightM: 14,
    docks: 8,
    powerKva: null,
    availability: "From 1 March",
    evidence: { level: "partial", label: "Documents under review" },
  },
  {
    id: "plot-ic-217",
    name: "Plot IC-217",
    type: "land",
    transaction: "buy",
    location: "dubai-industrial-city",
    image: img.prop3,
    price: "AED 7.86M",
    pricingBasis: "asking price · AED 85 per sq ft of plot",
    annualCost: null,
    areaSqFt: 92_500,
    clearHeightM: null,
    docks: null,
    powerKva: null,
    availability: "Available now",
    evidence: { level: "verified", label: "Title deed reviewed" },
  },
  {
    id: "qudra-works-b",
    name: "Qudra Works, Building B",
    type: "building",
    transaction: "rent",
    location: "dubai-investment-park",
    image: img.prop4,
    price: "AED 55",
    pricingBasis: "per sq ft / year, as stated by broker",
    annualCost: 1_001_000,
    areaSqFt: 18_200,
    clearHeightM: 9,
    docks: 2,
    powerKva: 250,
    availability: "Available now",
    evidence: { level: "unconfirmed", label: "Pricing not yet confirmed" },
  },
  {
    id: "quoz-yard-12",
    name: "Al Quoz Yard 12",
    type: "warehouse",
    transaction: "rent",
    location: "al-quoz",
    image: img.locAlQuoz,
    price: "AED 62",
    pricingBasis: "per sq ft / year, excl. service charge",
    annualCost: 607_600,
    areaSqFt: 9_800,
    clearHeightM: 8,
    docks: 1,
    powerKva: 150,
    availability: "Available now",
    evidence: { level: "partial", label: "Measurement pending" },
  },
  {
    id: "ja-south-plot-9",
    name: "Jebel Ali South, Plot 9",
    type: "land",
    transaction: "buy",
    location: "jebel-ali",
    image: img.catLand,
    price: "AED 5.2M",
    pricingBasis: "asking price · AED 104 per sq ft of plot",
    annualCost: null,
    areaSqFt: 50_000,
    clearHeightM: null,
    docks: null,
    powerKva: null,
    availability: "Available now",
    evidence: { level: "unconfirmed", label: "Awaiting owner documents" },
  },
];

export const locationName = (id: LocationId) =>
  LOCATIONS.find((l) => l.id === id)?.name ?? id;

export const typeLabel = (t: PropertyType) =>
  PROPERTY_TYPES.find((p) => p.id === t)?.label ?? t;

export const formatArea = (n: number) => `${n.toLocaleString("en-US")} sq ft`;
export const formatAed = (n: number) => `AED ${n.toLocaleString("en-US")}`;

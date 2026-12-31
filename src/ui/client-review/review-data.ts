// Fictional data for the /design-review dashboard sandbox. No real people,
// agencies, properties or prices; totals on screen are derived from these rows.
import { img } from "./images";

export const ROLES = ["admin", "buyer", "owner", "broker", "agency", "developer", "studio"] as const;
export type Role = (typeof ROLES)[number];
/** Any unknown value previews Super Admin. This picks a design, it never grants access. */
export const parseRole = (v: unknown): Role => ROLES.find((r) => r === v) ?? "admin";

export const matchesQuery = (query: string, ...fields: string[]) => {
  const q = query.trim().toLowerCase();
  return !q || fields.join(" ").toLowerCase().includes(q);
};

/* ---------- Super Admin ---------- */
export type QueueArea = "inventory" | "people" | "trust" | "studio" | "revenue";
export type QueueStatus = "open" | "correction" | "approved";
export type QueueItem = {
  id: string;
  subject: string;
  detail: string;
  agency: string;
  issue: string;
  area: QueueArea;
  ageHours: number;
  owner: string;
  status: QueueStatus;
  image?: string;
  /** A null value is a fact the submitter has not supplied. */
  facts: { label: string; value: string | null }[];
};
/** Only items with every fact supplied can be approved. */
export const canApprove = (i: QueueItem) => i.status !== "approved" && i.facts.every((f) => f.value !== null);
export const ageLabel = (h: number) => (h < 24 ? `${h}h` : `${Math.floor(h / 24)}d ${h % 24}h`);

export const QUEUE: QueueItem[] = [
  { id: "RV-2033", subject: "Al Quoz Yard 12", detail: "Warehouse · Al Quoz", agency: "Gulfline Realty", issue: "Measurement survey still pending", area: "inventory", ageHours: 96, owner: "Omar S.", status: "open", image: img.locAlQuoz,
    facts: [{ label: "Title deed", value: "Reviewed, matches owner" }, { label: "Usable area", value: null }, { label: "Clear height", value: "8.0 m" }, { label: "Asking rent", value: "AED 62 per sq ft / year" }] },
  { id: "RV-2036", subject: "Qudra Works, Building B", detail: "Industrial building · Dubai Investment Park", agency: "Meridian Industrial", issue: "Price differs from broker statement", area: "trust", ageHours: 74, owner: "Unassigned", status: "open", image: img.prop4,
    facts: [{ label: "Title deed", value: "Reviewed, matches owner" }, { label: "Usable area", value: "18,200 sq ft" }, { label: "Confirmed rent", value: null }, { label: "Service charge", value: null }] },
  { id: "RV-2038", subject: "Plot IC-217", detail: "Industrial plot · Dubai Industrial City", agency: "Gulfline Realty", issue: "New listing awaiting first review", area: "inventory", ageHours: 52, owner: "Omar S.", status: "open", image: img.prop3,
    facts: [{ label: "Title deed", value: "Reviewed, matches owner" }, { label: "Plot area", value: "92,500 sq ft" }, { label: "Zoning use", value: "Light industrial" }, { label: "Asking price", value: "AED 7.86M" }] },
  { id: "RV-2039", subject: "Invoice INV-0672", detail: "Studio Essential setup · AED 799", agency: "Haddad Properties", issue: "Refund requested on setup fee", area: "revenue", ageHours: 44, owner: "Noura K.", status: "open",
    facts: [{ label: "Amount", value: "AED 799" }, { label: "Order", value: "ST-112, cancelled before capture" }, { label: "Payment reference", value: null }] },
  { id: "RV-2041", subject: "Marsa Logistics Hub, Unit 4", detail: "Warehouse · Jebel Ali", agency: "Meridian Industrial", issue: "Service charge not stated", area: "inventory", ageHours: 31, owner: "Noura K.", status: "open", image: img.prop1,
    facts: [{ label: "Title deed", value: "Reviewed, matches owner" }, { label: "Usable area", value: "26,400 sq ft" }, { label: "Clear height", value: "12.0 m" }, { label: "Service charge", value: null }] },
  { id: "RV-2045", subject: "Tariq Mansoor", detail: "New broker · Meridian Industrial", agency: "Meridian Industrial", issue: "Identity document unreadable", area: "people", ageHours: 20, owner: "Unassigned", status: "open",
    facts: [{ label: "Broker card", value: "Valid to Aug 2027" }, { label: "Agency confirmation", value: "Received" }, { label: "Identity document", value: null }] },
  { id: "RV-2042", subject: "Studio order ST-118", detail: "Interactive 3D · Sahel Distribution Centre", agency: "Meridian Industrial", issue: "Final cut waiting for publish check", area: "studio", ageHours: 15, owner: "Noura K.", status: "open", image: img.studioWarehouse,
    facts: [{ label: "Client sign-off", value: "Received 24 Dec" }, { label: "Measurements shown", value: "Match the listing" }, { label: "Illustrative label", value: "Present on every scene" }] },
  { id: "RV-2044", subject: "Sahel Distribution Centre", detail: "Warehouse · Dubai South", agency: "Meridian Industrial", issue: "Power supply figure missing", area: "trust", ageHours: 9, owner: "Noura K.", status: "correction", image: img.prop2,
    facts: [{ label: "Title deed", value: "Reviewed, matches owner" }, { label: "Usable area", value: "48,000 sq ft" }, { label: "Power supply", value: null }] },
  { id: "RV-2049", subject: "Gulfline Realty", detail: "Agency registration renewal", agency: "Gulfline Realty", issue: "Renewed licence uploaded", area: "people", ageHours: 6, owner: "Omar S.", status: "open",
    facts: [{ label: "Trade licence", value: "Valid to Nov 2027" }, { label: "Office address", value: "Matches licence" }, { label: "Named manager", value: "Confirmed" }] },
  { id: "RV-2047", subject: "Jebel Ali South, Plot 9", detail: "Industrial plot · Jebel Ali", agency: "Gulfline Realty", issue: "Owner documents received, ready to check", area: "trust", ageHours: 4, owner: "Omar S.", status: "open", image: img.catLand,
    facts: [{ label: "Title deed", value: "Reviewed, matches owner" }, { label: "Plot area", value: "50,000 sq ft" }, { label: "Asking price", value: "AED 5.2M" }] },
  { id: "RV-2050", subject: "Saih Shuaib Plot 31", detail: "Industrial plot · Dubai Industrial City", agency: "Sahra Developments", issue: "Zoning use not stated", area: "inventory", ageHours: 2, owner: "Unassigned", status: "open", image: img.locDic,
    facts: [{ label: "Title deed", value: "Reviewed, matches owner" }, { label: "Plot area", value: "61,000 sq ft" }, { label: "Zoning use", value: null }] },
];
export const ACTIVITY = [
  { when: "08:40", text: "Noura K. requested a correction on RV-2044 (power supply)." },
  { when: "08:12", text: "Omar S. picked up RV-2047." },
  { when: "Yesterday", text: "RV-2031 approved: Dubai South Unit 7." },
  { when: "Yesterday", text: "Gulfline Realty uploaded a renewed licence." },
];
export const SERVICES = [
  { name: "Listing search", state: "Operational", ok: true },
  { name: "Document checks", state: "Delayed, about 12 min", ok: false },
  { name: "Studio media processing", state: "Operational", ok: true },
];
export const SCHEDULED = [
  { when: "Today 14:00", text: "Availability reminders to 18 owners" },
  { when: "Mon 28 Dec", text: "Monthly Studio invoices" },
];

/* ---------- Owner ---------- */
export const OWNER_LISTINGS = [
  { id: "o1", name: "Marsa Logistics Hub, Unit 4", place: "Jebel Ali", image: img.prop1, terms: "AED 42 per sq ft / year", confirmedDaysAgo: 3, enquiries: 6, correction: "Service charge not stated" as string | null },
  { id: "o2", name: "Marsa Logistics Hub, Unit 6", place: "Jebel Ali", image: img.catWarehouse, terms: "AED 44 per sq ft / year", confirmedDaysAgo: 19, enquiries: 2, correction: null },
  { id: "o3", name: "Al Quoz Yard 12", place: "Al Quoz", image: img.locAlQuoz, terms: "AED 62 per sq ft / year", confirmedDaysAgo: 34, enquiries: 4, correction: "Measurement survey still pending" },
  { id: "o4", name: "Jebel Ali South, Plot 9", place: "Jebel Ali", image: img.catLand, terms: "AED 5.2M asking", confirmedDaysAgo: 16, enquiries: 1, correction: null },
  { id: "o5", name: "Qudra Works, Building B", place: "Dubai Investment Park", image: img.prop4, terms: "AED 55 per sq ft / year", confirmedDaysAgo: 8, enquiries: 3, correction: null },
];
/** Availability older than this many days needs confirming again. */
export const STALE_AFTER_DAYS = 14;
export const ENQUIRY_WEEKS = [7, 9, 6, 11, 10, 13, 12, 16];

/* ---------- Broker ---------- */
export const STAGES = ["New", "Qualified", "Visit", "Negotiation", "Won"] as const;
export const LEADS = [
  { id: "b1", name: "Rashid Al Falasi", company: "Falasi Cold Chain", need: "18,000 sq ft chilled storage", property: "Sahel Distribution Centre", value: 1_824_000, stage: 3, dueHours: 3, due: "Today 15:30", task: "Call about the service charge" },
  { id: "b2", name: "Mei Tanaka", company: "Kite Robotics", need: "Light assembly unit, 250 kVA", property: "Qudra Works, Building B", value: 1_001_000, stage: 2, dueHours: 20, due: "Sun 27 Dec 10:00", task: "Site visit with operations lead" },
  { id: "b3", name: "Daniel Okafor", company: "Northline Trading", need: "26,000 sq ft, 4 docks", property: "Marsa Logistics Hub, Unit 4", value: 1_214_400, stage: 2, dueHours: 68, due: "Tue 29 Dec 10:30", task: "Visit confirmed, send access note" },
  { id: "b4", name: "Sara Lindqvist", company: "Fjord Parts", need: "Last-mile unit near the city", property: "Al Quoz Yard 12", value: 607_600, stage: 1, dueHours: 26, due: "Sun 27 Dec 16:00", task: "Send measured floor plan" },
  { id: "b5", name: "Imran Qureshi", company: "Qureshi Packaging", need: "Plot for build-to-suit", property: "Plot IC-217", value: 7_860_000, stage: 1, dueHours: 50, due: "Mon 28 Dec 12:00", task: "Share title deed summary" },
  { id: "b6", name: "Helena Costa", company: "Costa Ceramics", need: "Showroom with storage", property: "No property yet", value: 450_000, stage: 0, dueHours: 5, due: "Today 17:00", task: "First call" },
  { id: "b7", name: "Yusuf Demir", company: "Demir Freight", need: "Cross-dock, 8 doors", property: "No property yet", value: 1_600_000, stage: 0, dueHours: 30, due: "Sun 27 Dec 18:00", task: "Qualify budget and dates" },
  { id: "b8", name: "Anika Rao", company: "Rao Spices", need: "9,000 sq ft, food grade", property: "Al Quoz Yard 12", value: 607_600, stage: 4, dueHours: 200, due: "Mon 4 Jan", task: "Handover checklist" },
];

/* ---------- Agency ---------- */
export const TEAM = [
  { id: "layla", name: "Layla Haddad", capacity: 4 },
  { id: "omar", name: "Omar Siddiqui", capacity: 4 },
  { id: "priya", name: "Priya Nair", capacity: 3 },
  { id: "tariq", name: "Tariq Mansoor", capacity: 2 },
];
export const AGENCY_LEADS: { id: string; name: string; need: string; received: string; assignee: string | null }[] = [
  { id: "a1", name: "Falasi Cold Chain", need: "Chilled storage, Dubai South", received: "2 days ago", assignee: "layla" },
  { id: "a2", name: "Kite Robotics", need: "Light assembly unit", received: "3 days ago", assignee: "layla" },
  { id: "a3", name: "Northline Trading", need: "26,000 sq ft warehouse, 4 docks", received: "4 days ago", assignee: "layla" },
  { id: "a4", name: "Fjord Parts", need: "Last-mile unit, Al Quoz", received: "5 days ago", assignee: "layla" },
  { id: "a5", name: "Qureshi Packaging", need: "Plot for build-to-suit", received: "5 days ago", assignee: "omar" },
  { id: "a6", name: "Rao Spices", need: "Food-grade unit", received: "1 week ago", assignee: "priya" },
  { id: "a7", name: "Costa Ceramics", need: "Showroom with storage", received: "Today 09:10", assignee: null },
  { id: "a8", name: "Demir Freight", need: "Cross-dock, 8 doors", received: "Today 08:25", assignee: null },
  { id: "a9", name: "Halden Pharma", need: "Temperature-controlled, 12 m clear", received: "Yesterday", assignee: null },
  { id: "a10", name: "Zephyr Bikes", need: "Small unit with office", received: "Yesterday", assignee: null },
];

/* ---------- Developer ---------- */
export type UnitStatus = "available" | "reserved" | "leased";
export type Unit = { id: string; building: string; areaSqFt: number; rentPerSqFt: number; clearHeightM: number; docks: number; status: UnitStatus };
const units = (prefix: string, building: string, n: number, base: number, pattern: UnitStatus[]): Unit[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${prefix}-${building}${String(i + 1).padStart(2, "0")}`,
    building,
    areaSqFt: base + (i % 3) * 1800,
    rentPerSqFt: 36 + (i % 4) * 2,
    clearHeightM: 10 + (i % 2) * 2,
    docks: 1 + (i % 3),
    status: pattern[i % pattern.length] ?? "available",
  }));
export const DEVELOPMENTS = [
  { id: "marmoom", name: "Marmoom Logistics Park", place: "Dubai South", image: img.catWarehouse, buildings: [
    { id: "A", handover: "Handed over", units: units("MLP", "A", 6, 12_000, ["leased", "leased", "available", "reserved"]) },
    { id: "B", handover: "Q2 2027", units: units("MLP", "B", 5, 18_000, ["available", "reserved", "available"]) },
    { id: "C", handover: "Q4 2027", units: units("MLP", "C", 4, 24_000, ["available"]) },
  ] },
  { id: "saih", name: "Saih Shuaib Industrial Quarter", place: "Dubai Industrial City", image: img.catBuilding, buildings: [
    { id: "A", handover: "Handed over", units: units("SSQ", "A", 4, 9_000, ["leased", "leased", "leased", "available"]) },
    { id: "B", handover: "Q3 2027", units: units("SSQ", "B", 6, 15_000, ["reserved", "available"]) },
  ] },
];
export const UNIT_STATUS: Record<UnitStatus, string> = { available: "Available", reserved: "On hold", leased: "Leased" };

/* ---------- Studio client ---------- */
export const MILESTONES = ["Brief approved", "Site capture", "First cut", "Revisions", "Final delivery"];
export const SCENES = ["Approach and exterior", "Interior walkthrough", "Aerial pass", "Closing frame"];
export const REVISIONS_INCLUDED = 3;
export type Revision = { id: string; scene: string; note: string; when: string; state: "Delivered" | "In progress" | "Requested" };
export const STUDIO_PROJECTS: { id: string; name: string; kind: string; image: string; plan: string; price: string; milestone: number; revisions: Revision[] }[] = [
  { id: "villa", name: "Villa 14, Palm Ridge", kind: "Villa", image: img.studioVilla, plan: "Cinematic", price: "AED 2,499 setup + AED 149 / month", milestone: 3, revisions: [
    { id: "R2", scene: "Aerial pass", note: "Hold longer on the garden before the pull-back.", when: "22 Dec", state: "In progress" },
    { id: "R1", scene: "Approach and exterior", note: "Start at dusk rather than midday.", when: "18 Dec", state: "Delivered" },
  ] },
  { id: "apartment", name: "Residence 2204, Creek Tower", kind: "Apartment", image: img.studioApartment, plan: "Essential", price: "AED 799 setup + AED 99 / month", milestone: 4, revisions: [
    { id: "R1", scene: "Interior walkthrough", note: "Slow the move through the living room.", when: "11 Dec", state: "Delivered" },
  ] },
  { id: "commercial", name: "Harbour Row, Unit 3", kind: "Commercial", image: img.studioCommercial, plan: "Cinematic", price: "AED 2,499 setup + AED 149 / month", milestone: 1, revisions: [] },
  { id: "warehouse", name: "Sahel Distribution Centre", kind: "Warehouse", image: img.studioWarehouse, plan: "Interactive 3D", price: "AED 5,999 setup + AED 249 / month", milestone: 2, revisions: [] },
];

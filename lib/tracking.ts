import { ASSUMPTIONS, ENTRY_POINTS, HELIPADS, allOrigins, findPlace, haversineKm, implantPlace, type LatLng, type Place, type TransportJob } from "@/lib/logistics";

// Shipment timeline in the style of a courier waybill (SF Express and similar): a short row of
// milestones with a progress bar, and a log of scan events with time and street address.
//
// Alongside the organ, donor blood, spleen, and lymph node samples go to the HLA laboratory
// for the crossmatch. PODS assumption for the demo: the lab is the Hong Kong Red Cross Blood
// Transfusion Service at King's Park, and the crossmatch is reported 45 minutes after the
// samples arrive. Neither has been agreed with the service.

export const HLA_LAB: Place = {
  id: "hla-lab",
  name: "HLA laboratory, Hong Kong Red Cross Blood Transfusion Service",
  kind: "hospital",
  at: [22.3116, 114.1758],
  note: "15 King's Park Rise, Kowloon",
  address: "15 King's Park Rise, Kowloon",
};

// Known address for a named place, so fixed stops never wait for a street lookup.
function addressOf(name: string): string | undefined {
  if (name === HLA_LAB.name) return HLA_LAB.address;
  return [...allOrigins(), ...HELIPADS].find((place) => place.name === name)?.address;
}

export const TRACKING_ASSUMPTIONS = {
  packMin: 20, // organ packed and labelled before the vehicle leaves
  sampleDispatchMin: 15, // sample courier leaves this long before the organ
  crossmatchMin: 45, // lab turnaround once the samples arrive
};

export type MilestoneKey = "packed" | "sample_lab" | "in_transit" | "arrived" | "crossmatch";

export type TrackEvent = {
  // Minutes on the simulation clock. Negative events happened before dispatch.
  at: number;
  milestone?: MilestoneKey;
  title: string;
  place: string;
  // Point used to look up the street address.
  point: LatLng | null;
  // Known street address. Used instead of a lookup when set.
  address?: string;
  track: "organ" | "sample";
};

export const MILESTONE_LABELS: Record<MilestoneKey, string> = {
  packed: "Retrieved and packed",
  sample_lab: "Samples at HLA lab",
  in_transit: "In transit",
  arrived: "Arrived at theatre",
  crossmatch: "Crossmatch reported",
};

function sampleCourierMinutes(from: LatLng): number {
  const km = haversineKm(from, HLA_LAB.at) * ASSUMPTIONS.fallbackDetour;
  return Math.max(5, Math.round((km / ASSUMPTIONS.fallbackKmh) * 60 * ASSUMPTIONS.blueLightFactor));
}

export function buildEvents(job: TransportJob): TrackEvent[] {
  const origin = findPlace(job.originId);
  const destination = (job.destinationId ? findPlace(job.destinationId) : null) ?? implantPlace();
  const fromEntry = ENTRY_POINTS.some((place) => place.id === job.originId);
  const events: TrackEvent[] = [];

  events.push({
    at: -TRACKING_ASSUMPTIONS.packMin,
    milestone: "packed",
    title: fromEntry ? `Organ received from outside Hong Kong, checked and repacked` : `Organ retrieved, triple-bagged on ice, and labelled`,
    place: job.originName,
    point: origin?.at ?? null,
    track: "organ",
  });

  // The sample courier leaves before the organ and goes straight to the lab.
  const sampleStart = -TRACKING_ASSUMPTIONS.packMin + 5;
  const sampleArrive = sampleStart + (origin ? sampleCourierMinutes(origin.at) : 30);
  events.push({
    at: sampleStart,
    title: "Donor blood, spleen, and lymph node samples sent by courier",
    place: job.originName,
    point: origin?.at ?? null,
    track: "sample",
  });
  events.push({
    at: sampleArrive,
    milestone: "sample_lab",
    title: "Samples received at the HLA laboratory. Crossmatch started",
    place: HLA_LAB.name,
    point: HLA_LAB.at,
    track: "sample",
  });
  events.push({
    at: sampleArrive + TRACKING_ASSUMPTIONS.crossmatchMin,
    milestone: "crossmatch",
    title: "Crossmatch reported to the implanting team",
    place: HLA_LAB.name,
    point: HLA_LAB.at,
    track: "sample",
  });

  let clock = 0;
  job.plan.legs.forEach((leg, index) => {
    const start = leg.path[0] ?? null;
    if (leg.kind === "handover") {
      events.push({ at: clock, title: leg.label, place: leg.from, point: start, track: "organ" });
    } else {
      events.push({
        at: clock,
        milestone: index === 0 ? "in_transit" : undefined,
        title: index === 0 ? `Dispatched. ${leg.label} departed` : `${leg.label} departed`,
        place: leg.from,
        point: start,
        track: "organ",
      });
    }
    clock += leg.minutes;
  });
  events.push({
    at: job.plan.minutes,
    milestone: "arrived",
    title: job.receivedBy
      ? `Arrived. Organ received by ${job.receivedBy}`
      : "Arrived. Organ handed to the implant theatre team",
    place: job.destinationName,
    point: destination.at,
    track: "organ",
  });
  for (const event of events) event.address ??= addressOf(event.place);
  return events.sort((a, b) => a.at - b.at);
}

// Minutes on the simulation clock to a wall-clock time, counted from dispatch.
export function scenarioTime(job: TransportJob, minutes: number): Date | null {
  if (!job.dispatchedAt) return null;
  return new Date(new Date(job.dispatchedAt).getTime() + minutes * 60000);
}

// ---------- Street names ----------

// Reverse geocoding through the public OpenStreetMap Nominatim service. Its usage policy
// allows at most one request a second, so requests are queued. Only the moving organ is looked
// up; fixed stops carry their address. Results are kept in localStorage so a route that was
// followed before shows its streets at once.

const CACHE_KEY = "pods:streets:v1";
const CACHE_LIMIT = 800;
let cache: Map<string, string | null> | null = null;

function streets(): Map<string, string | null> {
  if (cache) return cache;
  cache = new Map();
  try {
    const saved = JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? "[]") as [string, string | null][];
    for (const [key, value] of saved) cache.set(key, value);
  } catch {
    // Start empty.
  }
  return cache;
}

function remember(key: string, value: string | null) {
  const map = streets();
  map.set(key, value);
  // Keep the newest entries only.
  while (map.size > CACHE_LIMIT) map.delete(map.keys().next().value!);
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify([...map]));
  } catch {
    // Storage full or blocked. The in-memory cache still works for this page.
  }
}
let queue: Promise<unknown> = Promise.resolve();
let lastRequest = 0;

function cacheKey(at: LatLng): string {
  return `${at[0].toFixed(4)},${at[1].toFixed(4)}`;
}

type NominatimAddress = Partial<
  Record<"house_number" | "road" | "pedestrian" | "footway" | "neighbourhood" | "suburb" | "quarter" | "city_district" | "city" | "town" | "village", string>
>;

function formatAddress(address: NominatimAddress): string | null {
  const road = address.road ?? address.pedestrian ?? address.footway;
  const street = road ? [address.house_number, road].filter(Boolean).join(" ") : null;
  const area = address.suburb ?? address.neighbourhood ?? address.quarter ?? address.city_district ?? address.town ?? address.village;
  const parts = [street, area].filter((part): part is string => Boolean(part));
  return parts.length ? [...new Set(parts)].join(", ") : null;
}

export function cachedStreet(at: LatLng): string | null | undefined {
  return streets().get(cacheKey(at));
}

export function lookupStreet(at: LatLng): Promise<string | null> {
  const key = cacheKey(at);
  if (streets().has(key)) return Promise.resolve(streets().get(key) ?? null);
  const run = queue.then(async () => {
    if (streets().has(key)) return streets().get(key) ?? null;
    const wait = Math.max(0, lastRequest + 1100 - Date.now());
    if (wait) await new Promise((resolve) => window.setTimeout(resolve, wait));
    lastRequest = Date.now();
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8000);
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=en&lat=${at[0]}&lon=${at[1]}`,
        { signal: controller.signal },
      );
      window.clearTimeout(timer);
      if (!response.ok) throw new Error(String(response.status));
      const data = (await response.json()) as { address?: NominatimAddress; error?: string };
      const street = data.address ? formatAddress(data.address) : null;
      remember(key, street);
      return street;
    } catch {
      // Not cached, so a later position can try again.
      return null;
    }
  });
  queue = run.catch(() => null);
  return run;
}

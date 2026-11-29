import { IMPLANT_HOSPITAL } from "@/lib/constants";
import { findHospital } from "@/lib/hospitals";
import type { Cluster, Donor, OrganId } from "@/lib/types";

// Transport logistics for an accepted organ. Routes are planned in the browser:
// road legs come from the public OSRM demo server (OpenStreetMap roads, no live traffic)
// and fall back to a straight-line estimate when it cannot be reached. Air legs are
// straight lines flown by a Government Flying Service helicopter.
// Tracking is simulated: the vehicle moves along the planned route on a clock.

export type LatLng = [number, number];

export type PlaceKind = "hospital" | "helipad" | "airport" | "border";

export type Place = {
  id: string;
  name: string;
  kind: PlaceKind;
  at: LatLng;
  note?: string;
  // Street address. Shown in the shipment timeline instead of looking the street up.
  address?: string;
  cluster?: Cluster;
  sector?: "public" | "private";
};

// One colour per PODS cluster zone, for map dots and the legend.
export const CLUSTER_COLOURS: Record<Cluster, string> = {
  "Hong Kong West": "#1f6fb2",
  "Hong Kong East": "#5b4bb7",
  "Kowloon Central": "#c0262d",
  "Kowloon East": "#d9822b",
  "Kowloon West": "#b3367a",
  "New Territories East": "#2f8f46",
  "New Territories West": "#7a6a12",
};

// Hospital coordinates are approximate main-entrance positions, read off OpenStreetMap.
// Good enough for routing a demo, not for dispatch.
const HOSPITAL_COORDS: Record<string, LatLng> = {
  "Queen Mary Hospital": [22.2699, 114.1312],
  "Grantham Hospital": [22.2539, 114.1577],
  "Pamela Youde Nethersole Eastern Hospital": [22.2697, 114.2365],
  "Ruttonjee Hospital": [22.2758, 114.1754],
  "Queen Elizabeth Hospital": [22.309, 114.1747],
  "Hong Kong Children's Hospital": [22.3243, 114.207],
  "United Christian Hospital": [22.3226, 114.228],
  "Tseung Kwan O Hospital": [22.3175, 114.27],
  "Princess Margaret Hospital": [22.3405, 114.1345],
  "Kwong Wah Hospital": [22.3149, 114.1726],
  "Caritas Medical Centre": [22.3406, 114.1527],
  "Yan Chai Hospital": [22.3696, 114.1192],
  "Prince of Wales Hospital": [22.3795, 114.201],
  "North District Hospital": [22.4966, 114.1246],
  "Alice Ho Miu Ling Nethersole Hospital": [22.4584, 114.1745],
  "Tuen Mun Hospital": [22.407, 113.976],
  "Pok Oi Hospital": [22.445, 114.041],
  "Gleneagles Hospital Hong Kong": [22.2487, 114.1566],
  "Canossa Hospital (Caritas)": [22.2776, 114.1493],
  "Matilda and War Memorial Hospital": [22.2642, 114.1526],
  "Hong Kong Sanatorium & Hospital": [22.2706, 114.1834],
  "St. Paul's Hospital": [22.2784, 114.1886],
  "Hong Kong Adventist Hospital – Stubbs Road": [22.2666, 114.1795],
  "HKSH Eastern Medical Centre": [22.281, 114.2276],
  "Hong Kong Baptist Hospital": [22.3335, 114.1815],
  "St. Teresa's Hospital": [22.3249, 114.1856],
  "Evangel Hospital": [22.3222, 114.1838],
  "Precious Blood Hospital (Caritas)": [22.3316, 114.1659],
  "Union Hospital": [22.387, 114.198],
  "CUHK Medical Centre": [22.418, 114.209],
  "Hong Kong Adventist Hospital – Tsuen Wan": [22.3785, 114.1105],
};

// Published street addresses of each hospital.
const HOSPITAL_ADDRESSES: Record<string, string> = {
  "Queen Mary Hospital": "102 Pok Fu Lam Road, Pok Fu Lam",
  "Grantham Hospital": "125 Wong Chuk Hang Road, Aberdeen",
  "Pamela Youde Nethersole Eastern Hospital": "3 Lok Man Road, Chai Wan",
  "Ruttonjee Hospital": "266 Queen's Road East, Wan Chai",
  "Queen Elizabeth Hospital": "30 Gascoigne Road, King's Park, Kowloon",
  "Hong Kong Children's Hospital": "1 Shing Cheong Road, Kowloon Bay",
  "United Christian Hospital": "130 Hip Wo Street, Kwun Tong",
  "Tseung Kwan O Hospital": "2 Po Ning Lane, Hang Hau, Tseung Kwan O",
  "Princess Margaret Hospital": "2-10 Princess Margaret Hospital Road, Lai Chi Kok",
  "Kwong Wah Hospital": "25 Waterloo Road, Yau Ma Tei",
  "Caritas Medical Centre": "111 Wing Hong Street, Sham Shui Po",
  "Yan Chai Hospital": "7-11 Yan Chai Street, Tsuen Wan",
  "Prince of Wales Hospital": "30-32 Ngan Shing Street, Sha Tin",
  "North District Hospital": "9 Po Kin Road, Sheung Shui",
  "Alice Ho Miu Ling Nethersole Hospital": "11 Chuen On Road, Tai Po",
  "Tuen Mun Hospital": "23 Tsing Chung Koon Road, Tuen Mun",
  "Pok Oi Hospital": "Au Tau, Yuen Long",
  "Gleneagles Hospital Hong Kong": "1 Nam Fung Path, Wong Chuk Hang",
  "Canossa Hospital (Caritas)": "1 Old Peak Road, Mid-Levels",
  "Matilda and War Memorial Hospital": "41 Mount Kellett Road, The Peak",
  "Hong Kong Sanatorium & Hospital": "2 Village Road, Happy Valley",
  "St. Paul's Hospital": "2 Eastern Hospital Road, Causeway Bay",
  "Hong Kong Adventist Hospital – Stubbs Road": "40 Stubbs Road, Happy Valley",
  "HKSH Eastern Medical Centre": "5A Kornhill Road, Quarry Bay",
  "Hong Kong Baptist Hospital": "222 Waterloo Road, Kowloon Tong",
  "St. Teresa's Hospital": "327 Prince Edward Road West, Kowloon City",
  "Evangel Hospital": "222 Argyle Street, Kowloon City",
  "Precious Blood Hospital (Caritas)": "113 Castle Peak Road, Sham Shui Po",
  "Union Hospital": "18 Fu Kin Street, Tai Wai, Sha Tin",
  "CUHK Medical Centre": "9 Chak Cheung Street, Sha Tin",
  "Hong Kong Adventist Hospital – Tsuen Wan": "199 Tsuen King Circuit, Tsuen Wan",
};

// Landing points for the helicopter leg. PODS assumption for the demo: which sites the
// GFS would actually use for an organ run is not verified and must be agreed with the GFS.
export const HELIPADS: Place[] = [
  { id: "gfs-hq", name: "GFS Headquarters, Chek Lap Kok", kind: "helipad", at: [22.3036, 113.9304], address: "18 Chun Wan Road, Chek Lap Kok" },
  { id: "sheung-wan", name: "Hong Kong–Macau Ferry Terminal heliport", kind: "helipad", at: [22.2893, 114.1519], address: "Shun Tak Centre, 200 Connaught Road Central, Sheung Wan" },
  { id: "pyneh", name: "Pamela Youde Nethersole Eastern Hospital helipad", kind: "helipad", at: [22.2701, 114.2372], address: "3 Lok Man Road, Chai Wan" },
  { id: "shek-kong", name: "Shek Kong Airfield", kind: "helipad", at: [22.4361, 114.0802], address: "Shek Kong, Yuen Long" },
];

// Where an organ enters Hong Kong from outside (cross-border or air cargo).
export const ENTRY_POINTS: Place[] = [
  { id: "hkia", name: "Hong Kong International Airport (cargo apron)", kind: "airport", at: [22.3089, 113.9186], note: "Organ arriving by commercial flight.", address: "Chek Lap Kok" },
  { id: "hzmb", name: "HZMB Hong Kong Port", kind: "border", at: [22.3012, 113.9515], note: "Road crossing from Macau and Zhuhai.", address: "Chek Lap Kok" },
  { id: "shenzhen-bay", name: "Shenzhen Bay Port (HK side)", kind: "border", at: [22.503, 113.9452], note: "Road crossing from Shenzhen.", address: "Shekou, Shenzhen (Hong Kong Port Area)" },
  { id: "lok-ma-chau", name: "Lok Ma Chau Control Point", kind: "border", at: [22.5143, 114.0659], note: "Road crossing from Futian.", address: "Lok Ma Chau, Yuen Long" },
];

export function hospitalPlace(name: string): Place | null {
  const at = HOSPITAL_COORDS[name];
  if (!at) return null;
  const hospital = findHospital(name);
  // Grantham is not a donor-referring hospital in the list; it sits in the Hong Kong West zone.
  return {
    id: `h:${name}`,
    name,
    kind: "hospital",
    at,
    address: HOSPITAL_ADDRESSES[name],
    cluster: hospital?.cluster ?? "Hong Kong West",
    sector: hospital?.sector ?? "public",
  };
}

export function allHospitals(): Place[] {
  return Object.keys(HOSPITAL_COORDS)
    .map(hospitalPlace)
    .filter((item): item is Place => item !== null);
}

export function allOrigins(): Place[] {
  return [...allHospitals(), ...ENTRY_POINTS];
}

export function findPlace(id: string): Place | null {
  return allOrigins().find((item) => item.id === id) ?? HELIPADS.find((item) => item.id === id) ?? null;
}

export function implantPlace(): Place {
  return hospitalPlace(IMPLANT_HOSPITAL)!;
}

// Maximum cold ischaemic time PODS allows per organ, matching the scoring rules.
export function coldLimitHours(organ: OrganId, donor?: Pick<Donor, "perfusionDevice"> | null): number {
  if (organ === "heart") return 2;
  if (organ === "lung") return donor?.perfusionDevice === "evlp" ? 10 : 8;
  return 12;
}

// ---------- Planning ----------

export type LegKind = "road" | "air" | "handover";

export type Leg = {
  kind: LegKind;
  label: string;
  from: string;
  to: string;
  path: LatLng[];
  distanceKm: number;
  minutes: number;
  source: "osrm" | "estimate" | "fixed";
};

// "local": donor and implant theatre are in the same hospital, so the organ is carried in-house.
export type TransportMode = "road" | "air" | "local";

export type RoutePlan = {
  mode: TransportMode;
  legs: Leg[];
  distanceKm: number;
  minutes: number;
};

// PODS assumptions, shown on the page.
export const ASSUMPTIONS = {
  blueLightFactor: 0.8, // ambulance on blue lights takes 80% of OSRM's normal car time
  fallbackDetour: 1.4, // road distance ≈ straight line × 1.4 when OSRM is unreachable
  fallbackKmh: 40,
  helicopterKmh: 230, // GFS H175 cruise is roughly 280 km/h; 230 allows for climb and approach
  helicopterOverheadMin: 8, // start-up, lift-off, and landing
  handoverMin: 10, // loading the organ box between vehicle and helicopter
};

export function haversineKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

async function roadLeg(from: Place, to: Place, label: string): Promise<Leg> {
  const base = { kind: "road" as const, label, from: from.name, to: to.name };
  try {
    const coords = `${from.at[1]},${from.at[0]};${to.at[1]},${to.at[0]}`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const response = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`,
      { signal: controller.signal },
    );
    window.clearTimeout(timer);
    if (!response.ok) throw new Error(String(response.status));
    const data = (await response.json()) as {
      routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[];
    };
    const route = data.routes?.[0];
    if (!route) throw new Error("no route");
    return {
      ...base,
      path: route.geometry.coordinates.map(([lng, lat]) => [lat, lng] as LatLng),
      distanceKm: round1(route.distance / 1000),
      minutes: Math.max(1, Math.round((route.duration / 60) * ASSUMPTIONS.blueLightFactor)),
      source: "osrm",
    };
  } catch {
    const km = haversineKm(from.at, to.at) * ASSUMPTIONS.fallbackDetour;
    return {
      ...base,
      path: [from.at, to.at],
      distanceKm: round1(km),
      minutes: Math.max(1, Math.round((km / ASSUMPTIONS.fallbackKmh) * 60)),
      source: "estimate",
    };
  }
}

function airLeg(from: Place, to: Place): Leg {
  const km = haversineKm(from.at, to.at);
  return {
    kind: "air",
    label: "GFS helicopter",
    from: from.name,
    to: to.name,
    path: [from.at, to.at],
    distanceKm: round1(km),
    minutes: Math.round((km / ASSUMPTIONS.helicopterKmh) * 60 + ASSUMPTIONS.helicopterOverheadMin),
    source: "fixed",
  };
}

function handover(at: Place, label: string): Leg {
  return {
    kind: "handover",
    label,
    from: at.name,
    to: at.name,
    path: [at.at],
    distanceKm: 0,
    minutes: ASSUMPTIONS.handoverMin,
    source: "fixed",
  };
}

function nearestPad(place: Place): Place {
  return [...HELIPADS].sort((a, b) => haversineKm(place.at, a.at) - haversineKm(place.at, b.at))[0];
}

function summarise(mode: TransportMode, legs: Leg[]): RoutePlan {
  return {
    mode,
    legs,
    distanceKm: round1(legs.reduce((sum, leg) => sum + leg.distanceKm, 0)),
    minutes: legs.reduce((sum, leg) => sum + leg.minutes, 0),
  };
}

// Donor and implant theatre in the same hospital: one in-house handover, no vehicle.
export function localPlan(place: Place): RoutePlan {
  return summarise("local", [handover(place, "In-hospital transfer")]);
}

// Plans every mode that makes sense between two places. A helicopter option is offered
// only when the nearest landing points at each end are different.
export async function planRoutes(origin: Place, destination: Place): Promise<RoutePlan[]> {
  const plans: Promise<RoutePlan>[] = [
    roadLeg(origin, destination, "Ambulance").then((leg) => summarise("road", [leg])),
  ];
  const padA = nearestPad(origin);
  const padB = nearestPad(destination);
  if (padA.id !== padB.id) {
    plans.push(
      (async () => {
        const legs: Leg[] = [];
        if (haversineKm(origin.at, padA.at) > 0.3) legs.push(await roadLeg(origin, padA, "Ambulance to helipad"));
        legs.push(handover(padA, "Load helicopter"));
        legs.push(airLeg(padA, padB));
        legs.push(handover(padB, "Transfer to ambulance"));
        if (haversineKm(padB.at, destination.at) > 0.3) legs.push(await roadLeg(padB, destination, "Ambulance to implant theatre"));
        return summarise("air", legs);
      })(),
    );
  }
  return (await Promise.all(plans)).sort((a, b) => a.minutes - b.minutes);
}

// ---------- Simulation ----------

export type TransportStatus = "planned" | "en_route" | "delivered";

export type TransportJob = {
  id: string;
  matchId: string;
  organ: OrganId;
  donorName: string;
  recipientName: string;
  originId: string;
  originName: string;
  // Older jobs have no destinationId; they went to the implant hospital.
  destinationId?: string;
  destinationName: string;
  plan: RoutePlan;
  // Cold time already used when the offer was accepted, and the organ's limit.
  coldAtStartHours: number;
  coldLimitHours: number;
  status: TransportStatus;
  createdAt: string;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  // In-hospital transfers are closed by a named member of the theatre team, not by the clock.
  receivedBy?: string;
  // Simulation clock: minutes of route covered at `anchorAt`, advancing at `speed` × real time.
  progressMin: number;
  anchorAt: string | null;
  speed: number;
};

export function simMinutes(job: TransportJob, now: number): number {
  if (job.status === "planned") return 0;
  if (job.status === "delivered" || !job.anchorAt) return Math.min(job.progressMin, job.plan.minutes);
  const elapsed = ((now - new Date(job.anchorAt).getTime()) / 60000) * job.speed;
  return Math.min(job.plan.minutes, job.progressMin + Math.max(0, elapsed));
}

// An in-hospital transfer is delivered only when the theatre team confirms receipt.
export function needsReceipt(job: TransportJob): boolean {
  return job.plan.mode === "local";
}

// The organ has reached the end of its route but nobody has confirmed receipt yet.
export function awaitingReceipt(job: TransportJob, now: number): boolean {
  return needsReceipt(job) && job.status === "en_route" && simMinutes(job, now) >= job.plan.minutes;
}

// True when a vehicle shipment's clock has run out and it should be recorded as delivered.
export function hasArrived(job: TransportJob, now: number): boolean {
  return job.status === "en_route" && !needsReceipt(job) && simMinutes(job, now) >= job.plan.minutes;
}

// A shipment whose clock has run past the end of its route has arrived, whichever page is open.
// Returns the delivered job, timed to the moment it arrived, or the job unchanged.
export function settleJob(job: TransportJob, now: number): TransportJob {
  if (!job.anchorAt || !hasArrived(job, now)) return job;
  const realMinutesToArrive = (job.plan.minutes - job.progressMin) / Math.max(job.speed, 0.0001);
  const arrivedAt = new Date(new Date(job.anchorAt).getTime() + realMinutesToArrive * 60000).toISOString();
  return { ...job, status: "delivered", progressMin: job.plan.minutes, anchorAt: null, deliveredAt: arrivedAt };
}

export type Position = {
  at: LatLng;
  legIndex: number;
  // Path covered so far, for drawing the travelled line.
  travelled: LatLng[];
};

function pathLengthKm(path: LatLng[]): number[] {
  const cumulative = [0];
  for (let i = 1; i < path.length; i += 1) cumulative.push(cumulative[i - 1] + haversineKm(path[i - 1], path[i]));
  return cumulative;
}

function pointAlong(path: LatLng[], share: number): { at: LatLng; travelled: LatLng[] } {
  if (path.length === 1) return { at: path[0], travelled: [path[0]] };
  const cumulative = pathLengthKm(path);
  const total = cumulative[cumulative.length - 1];
  const target = total * Math.min(1, Math.max(0, share));
  let i = 1;
  while (i < path.length - 1 && cumulative[i] < target) i += 1;
  const span = cumulative[i] - cumulative[i - 1] || 1;
  const t = (target - cumulative[i - 1]) / span;
  const at: LatLng = [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t];
  return { at, travelled: [...path.slice(0, i), at] };
}

export function positionAt(plan: RoutePlan, minutes: number): Position {
  let left = minutes;
  const travelled: LatLng[] = [];
  for (let index = 0; index < plan.legs.length; index += 1) {
    const leg = plan.legs[index];
    if (left <= leg.minutes || index === plan.legs.length - 1) {
      const point = pointAlong(leg.path, leg.minutes ? left / leg.minutes : 1);
      return { at: point.at, legIndex: index, travelled: [...travelled, ...point.travelled] };
    }
    left -= leg.minutes;
    travelled.push(...leg.path);
  }
  const last = plan.legs[plan.legs.length - 1];
  return { at: last.path[last.path.length - 1], legIndex: plan.legs.length - 1, travelled };
}

export function modeLabel(mode: TransportMode): string {
  if (mode === "local") return "In-hospital transfer";
  return mode === "air" ? "Helicopter and ambulance" : "Ambulance by road";
}

export function formatMinutes(total: number): string {
  const rounded = Math.round(total);
  if (rounded < 60) return `${rounded} min`;
  return `${Math.floor(rounded / 60)} h ${String(rounded % 60).padStart(2, "0")} min`;
}

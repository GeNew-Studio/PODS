import { demoSignature, donorDocuments } from "@/lib/documents";
import { EMPTY_SEROLOGY, bloodLabel, isHistorical } from "@/lib/constants";
import { addDays, daysBetween, isIsoDate, round1, todayIso } from "@/lib/format";
import { normalizeOperativeReport, normalizeProgressNote, type OperativeReport, type OrganReport, type ProgressNote } from "@/lib/clinical";
import { settleJob, type TransportJob } from "@/lib/logistics";
import { sampleDonors, sampleRecipients } from "@/lib/seed";
import type {
  AlcoholUse,
  BloodType,
  CancerStatus,
  ClinicalDocument,
  Cluster,
  DecisionStatus,
  Donor,
  DonorStatus,
  Ethnicity,
  FunctionalStatus,
  MatchRecord,
  OrganId,
  OutcomeStatus,
  PerfusionDevice,
  Profile,
  RankedRow,
  Recipient,
  SerologyResult,
} from "@/lib/types";

// Browser storage for the static (GitHub Pages) build. Each visitor gets their own
// copy of the sample data in localStorage. Signed copies live in IndexedDB.

type Store = {
  donors: Record<string, Donor>;
  recipients: Record<string, Recipient>;
  matches: Record<string, MatchRecord>;
  documents: Record<string, ClinicalDocument>;
  transports: Record<string, TransportJob>;
  // Keyed by donor id, match id, and note id. Older stores load without them.
  organReports: Record<string, OrganReport>;
  operations: Record<string, OperativeReport>;
  progressNotes: Record<string, ProgressNote>;
};

// v4: Rhesus status, HKID, serology, registry dates, and the historical list (HA registry format).
// v3: NHS heart tiers and liver UKELD routes (v2 added real HK hospitals, liver, ethnicity, outcome, DBD/DCD).
const STORAGE_KEY = "pods:data:v4";
export const CHANGE_EVENT = "pods-change";

let memory: Store | null = null;

function emptyStore(): Store {
  return { donors: {}, recipients: {}, matches: {}, documents: {}, transports: {}, organReports: {}, operations: {}, progressNotes: {} };
}

function sampleStore(): Store {
  const store = emptyStore();
  for (const item of sampleDonors()) store.donors[item.id] = item;
  for (const item of sampleRecipients()) store.recipients[item.id] = item;
  ensureDonorDocuments(store);
  return store;
}

function ensureDonorDocuments(store: Store) {
  const createdAt = "2026-10-08T02:00:00.000Z";
  for (const donor of Object.values(store.donors)) {
    for (const document of donorDocuments(normalizeDonor(donor), createdAt)) {
      if (!store.documents[document.id]) store.documents[document.id] = document;
    }
  }
}

function load(): Store {
  if (memory) return memory;
  let store: Store | null = null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) store = { ...emptyStore(), ...(JSON.parse(raw) as Partial<Store>) };
  } catch {
    store = null;
  }
  if (!store || Object.keys(store.donors).length === 0) store = sampleStore();
  else if (Object.keys(store.documents).length === 0) ensureDonorDocuments(store);
  memory = store;
  persist(false);
  return store;
}

function persist(notify = true) {
  if (!memory) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // Storage can be full or blocked (private mode). Data stays in memory for this tab.
  }
  if (notify) window.dispatchEvent(new Event(CHANGE_EVENT));
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    memory = null;
    window.dispatchEvent(new Event(CHANGE_EVENT));
  });
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalizeDonor(donor: Donor): Donor {
  const status = donor.status === "accepted" ? "accepted" : "offered";
  return { ...donor, ethnicity: donor.ethnicity ?? "chinese", rhesus: donor.rhesus === "neg" ? "neg" : "pos", status };
}

export function normalizeRecipient(recipient: Recipient): Recipient {
  const outcome = recipient.outcome ?? (recipient.active ? "waiting" : "suspended");
  const today = todayIso();
  const profile = { ...recipient.profile };
  // Older records kept CMV (lung) and HBsAg (liver) as profile flags. Serology is now the single source.
  const serology = recipient.serology
    ? { ...EMPTY_SEROLOGY, ...recipient.serology }
    : {
        ...EMPTY_SEROLOGY,
        cmvIgg: "cmvPositive" in profile ? (profile.cmvPositive === true ? "pos" : "neg") : "nd",
        hbsag: "hbsAgPositive" in profile ? (profile.hbsAgPositive === true ? "pos" : "neg") : "nd",
      } as Recipient["serology"];
  if (recipient.organ === "lung") profile.cmvPositive = serology.cmvIgg === "pos";
  if (recipient.organ === "liver") profile.hbsAgPositive = serology.hbsag === "pos";
  const historical = isHistorical(outcome);
  const removedDate = historical ? (recipient.removedDate && isIsoDate(recipient.removedDate) ? recipient.removedDate : today) : null;
  const onListDate = isIsoDate(recipient.onListDate ?? "")
    ? recipient.onListDate
    : addDays(removedDate ?? today, -(recipient.daysWaiting ?? 0));
  const registrationDate = isIsoDate(recipient.registrationDate ?? "") ? recipient.registrationDate : onListDate;
  const parts = splitName(recipient.name ?? "");
  const surname = recipient.surname?.trim() || parts.surname;
  const givenNames = recipient.givenNames?.trim() || parts.givenNames;
  return {
    ...recipient,
    surname,
    givenNames,
    name: [givenNames, surname].filter(Boolean).join(" "),
    profile,
    ethnicity: recipient.ethnicity ?? "chinese",
    rhesus: recipient.rhesus === "neg" ? "neg" : "pos",
    hkid: recipient.hkid ?? "",
    serology,
    donorSpecificAntibody: recipient.donorSpecificAntibody ?? "nd",
    dsaDetail: recipient.dsaDetail ?? "",
    registrationDate,
    onListDate,
    removedDate,
    removalReason: historical ? (recipient.removalReason ?? "") : "",
    daysWaiting: Math.max(0, daysBetween(onListDate, removedDate ?? today)),
    outcome,
    active: outcome === "waiting",
  };
}

function normalizeDocument(document: ClinicalDocument): ClinicalDocument {
  return { ...document, donationPathway: document.donationPathway ?? "DBD" };
}

function normalizeRow(row: RankedRow): RankedRow {
  return { ...row, mismatch: row.mismatch ?? round1(100 - row.score) };
}

function normalizeMatch(match: MatchRecord): MatchRecord {
  const eligible = (match.eligible?.length ? match.eligible : match.top).map(normalizeRow);
  return { ...match, eligible, top: eligible.slice(0, 3), offeredAt: match.offeredAt ?? null, decidedAt: match.decidedAt ?? null };
}

// Older records only had a full name. Treat the last word as the surname.
function splitName(name: string): { surname: string; givenNames: string } {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return { surname: words[0] ?? "", givenNames: "" };
  return { surname: words[words.length - 1], givenNames: words.slice(0, -1).join(" ") };
}

export async function listDonors(): Promise<Donor[]> {
  return Object.values(load().donors)
    .map((item) => normalizeDonor(clone(item)))
    .sort((a, b) => a.organ.localeCompare(b.organ) || a.name.localeCompare(b.name));
}

export async function getDonor(id: string): Promise<Donor | null> {
  const item = load().donors[id];
  return item ? normalizeDonor(clone(item)) : null;
}

export async function listRecipients(organ?: OrganId): Promise<Recipient[]> {
  return Object.values(load().recipients)
    .map((item) => normalizeRecipient(clone(item)))
    .filter((item) => (organ ? item.organ === organ : true))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getRecipient(id: string): Promise<Recipient | null> {
  const item = load().recipients[id];
  return item ? normalizeRecipient(clone(item)) : null;
}

export async function saveDonor(donor: Donor): Promise<void> {
  const store = load();
  store.donors[donor.id] = clone(donor);
  for (const document of donorDocuments(donor, new Date().toISOString())) {
    if (!store.documents[document.id]) store.documents[document.id] = document;
  }
  // Keep every document for this donor in step with the donor record.
  for (const document of Object.values(store.documents)) {
    if (document.donorId !== donor.id) continue;
    document.donorName = donor.name;
    document.hospital = donor.hospital;
    document.causeOfDeath = donor.causeOfDeath;
    document.donationPathway = donor.circulatoryDeath ? "DCD" : "DBD";
    document.donorBlood = bloodLabel(donor);
  }
  persist();
}

export async function saveRecipient(recipient: Recipient): Promise<void> {
  load().recipients[recipient.id] = clone(normalizeRecipient(recipient));
  persist();
}

export async function listMatches(): Promise<MatchRecord[]> {
  return Object.values(load().matches)
    .map((item) => normalizeMatch(clone(item)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getMatch(id: string): Promise<MatchRecord | null> {
  const item = load().matches[id];
  return item ? normalizeMatch(clone(item)) : null;
}

export async function saveMatch(match: MatchRecord): Promise<void> {
  load().matches[match.id] = clone(match);
  persist();
}

export async function restoreSample(): Promise<void> {
  memory = sampleStore();
  await clearFiles();
  persist();
}

export async function listDocuments(): Promise<ClinicalDocument[]> {
  return Object.values(load().documents)
    .map((item) => normalizeDocument(clone(item)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.title.localeCompare(b.title));
}

export async function listDonorDocuments(donorId: string): Promise<ClinicalDocument[]> {
  const documents = await listDocuments();
  return documents.filter((item) => item.donorId === donorId && item.kind !== "recipient_consent");
}

export async function getDocument(id: string): Promise<ClinicalDocument | null> {
  const item = load().documents[id];
  return item ? normalizeDocument(clone(item)) : null;
}

export async function saveDocument(document: ClinicalDocument): Promise<void> {
  load().documents[document.id] = clone(document);
  persist();
}

export async function findRecipientConsent(matchId: string, recipientId: string): Promise<ClinicalDocument | null> {
  const documents = await listDocuments();
  return (
    documents.find(
      (item) => item.kind === "recipient_consent" && item.matchId === matchId && item.recipientId === recipientId,
    ) ?? null
  );
}

// Saves any shipment that has arrived since it was last read, so its status is right on every page.
function settled(job: TransportJob): TransportJob {
  const next = settleJob(job, Date.now());
  if (next !== job) {
    load().transports[job.id] = next;
    persist(false);
  }
  return next;
}

export async function listTransports(): Promise<TransportJob[]> {
  return Object.values(load().transports)
    .map((item) => clone(settled(item)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getTransport(id: string): Promise<TransportJob | null> {
  const item = load().transports[id];
  return item ? clone(settled(item)) : null;
}

export async function findTransportForMatch(matchId: string): Promise<TransportJob | null> {
  const item = Object.values(load().transports).find((job) => job.matchId === matchId);
  return item ? clone(settled(item)) : null;
}

export async function saveTransport(job: TransportJob): Promise<void> {
  load().transports[job.id] = clone(job);
  persist();
}

export async function deleteTransport(id: string): Promise<void> {
  delete load().transports[id];
  persist();
}

// ---------- Clinical records ----------

export async function getOrganReport(donorId: string): Promise<OrganReport | null> {
  const item = load().organReports[donorId];
  return item ? clone(item) : null;
}

export async function listOrganReports(): Promise<OrganReport[]> {
  return Object.values(load().organReports).map((item) => clone(item));
}

export async function saveOrganReport(report: OrganReport): Promise<void> {
  load().organReports[report.donorId] = clone({ ...report, updatedAt: new Date().toISOString() });
  persist();
}

export async function getOperativeReport(matchId: string): Promise<OperativeReport | null> {
  const item = load().operations[matchId];
  return item ? normalizeOperativeReport(clone(item)) : null;
}

export async function listOperativeReports(): Promise<OperativeReport[]> {
  return Object.values(load().operations).map((item) => normalizeOperativeReport(clone(item)));
}

export async function saveOperativeReport(report: OperativeReport): Promise<void> {
  load().operations[report.matchId] = clone({ ...report, updatedAt: new Date().toISOString() });
  persist();
}

export async function listProgressNotes(matchId?: string): Promise<ProgressNote[]> {
  return Object.values(load().progressNotes)
    .filter((item) => (matchId ? item.matchId === matchId : true))
    .map((item) => normalizeProgressNote(clone(item)))
    .sort((a, b) => b.writtenAt.localeCompare(a.writtenAt));
}

export async function saveProgressNote(note: ProgressNote): Promise<void> {
  load().progressNotes[note.id] = clone(note);
  persist();
}

export async function deleteFile(storedName: string): Promise<void> {
  try {
    await fileRequest<undefined>("readwrite", (store) => store.delete(storedName));
  } catch {
    // Already gone.
  }
}

// Signed copies can be too large for localStorage, so they are kept in IndexedDB.

const FILE_DB = "pods-files";
const FILE_STORE = "files";

function openFiles(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(FILE_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(FILE_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function fileRequest<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openFiles();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(FILE_STORE, mode).objectStore(FILE_STORE));
      request.onsuccess = () => resolve(request.result as T);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveFile(storedName: string, file: Blob): Promise<void> {
  await fileRequest<IDBValidKey>("readwrite", (store) => store.put(file, storedName));
}

export async function getFile(storedName: string): Promise<Blob | null> {
  try {
    const stored = await fileRequest<Blob | undefined>("readonly", (store) => store.get(storedName));
    if (stored) return stored;
  } catch {
    // Fall through to the built-in demo copies.
  }
  return demoSignature(storedName);
}

async function clearFiles(): Promise<void> {
  try {
    await fileRequest<undefined>("readwrite", (store) => store.clear());
  } catch {
    // Nothing to clear.
  }
}

export function asOrgan(value: string): OrganId {
  if (value === "heart" || value === "lung" || value === "liver") return value;
  throw new Error("Organ must be heart, liver, or lung.");
}

export function asBlood(value: string): BloodType {
  if (value === "O" || value === "A" || value === "B" || value === "AB") return value;
  throw new Error("Blood group is not valid.");
}

export function asSerology(value: string): SerologyResult {
  if (value === "pos" || value === "neg" || value === "nd") return value;
  throw new Error("Serology result must be positive, negative, or not done.");
}

export function asCluster(value: string): Cluster {
  const clusters: Cluster[] = [
    "Hong Kong West",
    "Hong Kong East",
    "Kowloon Central",
    "Kowloon East",
    "Kowloon West",
    "New Territories East",
    "New Territories West",
  ];
  if (clusters.includes(value as Cluster)) return value as Cluster;
  throw new Error("Hospital cluster is not valid.");
}

export function asAlcohol(value: string): AlcoholUse {
  if (value === "none" || value === "social" || value === "heavy") return value;
  throw new Error("Alcohol history is not valid.");
}

export function asPerfusion(value: string): PerfusionDevice {
  if (value === "none" || value === "ocs" || value === "evlp" || value === "organox" || value === "hmp") return value;
  throw new Error("Perfusion device is not valid.");
}

export function asCancer(value: string): CancerStatus {
  if (value === "none" || value === "remission" || value === "active") return value;
  throw new Error("Cancer status is not valid.");
}

export function asFunction(value: string): FunctionalStatus {
  if (value === "good" || value === "fair" || value === "poor") return value;
  throw new Error("Functional status is not valid.");
}

export function asDecision(value: string): DecisionStatus {
  if (value === "offered" || value === "accepted" || value === "declined") return value;
  throw new Error("Decision is not valid.");
}

export function asDonorStatus(value: string): DonorStatus {
  if (value === "accepted") return "accepted";
  return "offered";
}

export function asEthnicity(value: string): Ethnicity {
  const allowed: Ethnicity[] = ["chinese", "filipino", "indonesian", "south_asian", "other_asian", "white", "mixed_other"];
  if (allowed.includes(value as Ethnicity)) return value as Ethnicity;
  throw new Error("Ethnicity is not valid.");
}

export function asOutcome(value: string): OutcomeStatus {
  const allowed: OutcomeStatus[] = [
    "waiting",
    "suspended",
    "transplanted",
    "removed_deteriorated",
    "removed_improved",
    "died_waiting",
  ];
  if (allowed.includes(value as OutcomeStatus)) return value as OutcomeStatus;
  throw new Error("Outcome status is not valid.");
}

export function asProfile(value: unknown): Profile {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Profile;
}

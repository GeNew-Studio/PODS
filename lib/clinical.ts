import type { OrganId } from "@/lib/types";

// Clinical records added after an offer: the retrieval surgeon's organ report (with photos),
// the implant operative report with its swab, sharps, and instrument count, and the
// post-operative progress notes co-signed by the attending physician.
//
// Field choices follow published practice, adapted for the demo:
// - Organ report: modelled on the UK HTA-A organ form completed by the retrieving surgeon
//   (anatomy, damage, perfusion fluid, packaging), plus photos taken at the back table.
// - Count sheet: AORN and WHO Surgical Safety Checklist practice. Baseline count before
//   incision, items added during the case, a closing count of the cavity, and a final count
//   at skin closure, done aloud by the scrub and circulating nurse, with the surgeon told.
// - Progress notes: daily SOAP notes by the medical team, with transplant-specific graft
//   function and immunosuppression, reviewed and co-signed by the attending.

// ---------- Organ retrieval report ----------

export type OrganVerdict = "suitable" | "conditional" | "not_suitable";

export const VERDICT_LABELS: Record<OrganVerdict, string> = {
  suitable: "Suitable for transplant",
  conditional: "Suitable with conditions",
  not_suitable: "Not suitable",
};

export type OrganPhoto = {
  id: string;
  storedName: string;
  fileName: string;
  view: string;
  caption: string;
  addedAt: string;
};

export type OrganReport = {
  donorId: string;
  organ: OrganId;
  surgeon: string;
  team: string;
  // datetime-local strings (YYYY-MM-DDTHH:mm), as typed.
  crossClampAt: string;
  perfusionFluid: string;
  perfusionVolumeL: number | null;
  perfusionRoute: string;
  anatomy: Record<string, string>;
  vessels: string;
  damage: "none" | "minor" | "major";
  damageDetail: string;
  biopsy: boolean;
  biopsyResult: string;
  operativeNotes: string;
  photos: OrganPhoto[];
  checklist: Record<string, boolean>;
  verdict: OrganVerdict | null;
  verdictReason: string;
  signedBy: string;
  signedAt: string | null;
  updatedAt: string;
};

export const PHOTO_VIEWS = ["Anterior surface", "Posterior surface", "Hilum and vessels", "Cut surface", "Back-table preparation", "Packaged organ", "Other"];

export type ChoiceField = { key: string; label: string; options: string[] };

// Anatomy recorded by the retrieving surgeon. Liver arterial variants follow the Michels classification.
export const ANATOMY_FIELDS: Record<OrganId, ChoiceField[]> = {
  liver: [
    {
      key: "hepaticArtery",
      label: "Hepatic arterial anatomy",
      options: [
        "Standard: common hepatic artery from coeliac trunk",
        "Replaced right hepatic artery from SMA",
        "Accessory right hepatic artery from SMA",
        "Replaced left hepatic artery from left gastric",
        "Accessory left hepatic artery from left gastric",
        "Replaced common hepatic artery from SMA",
        "Other variant (describe below)",
      ],
    },
    { key: "arterialPatch", label: "Arterial conduit", options: ["Aortic (Carrel) patch with coeliac trunk", "Coeliac and SMA on a single aortic patch", "Coeliac trunk only, no patch", "Iliac artery graft sent"] },
    { key: "portalVein", label: "Portal vein", options: ["Single, normal", "Trifurcation", "Thrombus seen", "Short (iliac vein graft sent)"] },
    { key: "bileDuct", label: "Bile duct", options: ["Single duct, flushed clear", "Two ducts", "Not flushed clear"] },
    { key: "steatosis", label: "Macrosteatosis (visual estimate)", options: ["None", "Mild, under 30%", "Moderate, 30 to 60%", "Severe, over 60%"] },
    { key: "appearance", label: "Appearance", options: ["Soft, sharp edge, uniform colour", "Firm", "Nodular", "Patchy perfusion"] },
  ],
  heart: [
    { key: "coronaries", label: "Coronary arteries on palpation", options: ["Soft", "Focal plaque", "Diffuse calcification"] },
    { key: "lv", label: "Left ventricle (visual)", options: ["Good contractility", "Mildly reduced", "Poor"] },
    { key: "rv", label: "Right ventricle (visual)", options: ["Good", "Dilated", "Poor"] },
    { key: "contusion", label: "Contusion", options: ["None", "Minor", "Extensive"] },
    { key: "septum", label: "Atrial septum", options: ["Intact", "PFO, closed on back table", "ASD"] },
    { key: "greatVessels", label: "Great vessel length", options: ["Aorta and PA adequate", "Short aorta", "Short PA", "Arch and innominate taken"] },
    { key: "cavae", label: "SVC and IVC cuff", options: ["Adequate for bicaval", "Short SVC (azygos taken)", "Short IVC"] },
  ],
  lung: [
    { key: "expansion", label: "Inspection after recruitment", options: ["Fully expanded", "Patchy atelectasis", "Consolidation"] },
    { key: "deflation", label: "Deflation test", options: ["Collapses well", "Slow to deflate", "Does not deflate (air trapping)"] },
    { key: "oedema", label: "Oedema", options: ["None", "Mild", "Significant"] },
    { key: "nodules", label: "Palpation", options: ["No nodules or masses", "Nodule felt (describe below)"] },
    { key: "bronchoscopy", label: "Bronchoscopy", options: ["Clear airways", "Mild secretions", "Purulent secretions", "Aspiration seen"] },
    { key: "laCuff", label: "Left atrial cuff", options: ["Adequate both sides", "Short left", "Short right"] },
    { key: "retrograde", label: "Retrograde flush", options: ["Clear effluent", "Small clots removed", "Large emboli removed"] },
  ],
};

export const PERFUSION_FLUIDS: Record<OrganId, string[]> = {
  liver: ["UW (Belzer) solution", "HTK (Custodiol)", "IGL-1", "Celsior"],
  heart: ["St Thomas' cardioplegia", "HTK (Custodiol)", "Celsior", "Del Nido cardioplegia"],
  lung: ["Perfadex Plus (low-potassium dextran)", "Celsior"],
};

export const PERFUSION_ROUTES: Record<OrganId, string[]> = {
  liver: ["Aortic and portal in situ flush", "Aortic flush only, portal on back table"],
  heart: ["Antegrade via aortic root"],
  lung: ["Antegrade via PA, retrograde via pulmonary veins on back table", "Antegrade via PA only"],
};

export const VESSEL_PROMPTS: Record<OrganId, string> = {
  liver:
    "For example: coeliac trunk taken on an aortic patch. GDA ligated and divided. SMA divided below the replaced right hepatic artery. Portal vein divided at the splenic confluence. CBD divided above the duodenum. Suprahepatic IVC divided at the diaphragm, infrahepatic IVC above the renal veins.",
  heart:
    "For example: SVC ligated above the azygos and divided. IVC divided at the pericardial reflection. Aorta divided at the innominate artery. Main PA divided at the bifurcation. Pulmonary veins divided leaving an adequate left atrial cuff for the lung team.",
  lung:
    "For example: PA divided at the bifurcation. Left atrium divided leaving a cuff around both pairs of pulmonary veins. Trachea stapled two rings above the carina with lungs half inflated.",
};

export const SUITABILITY_CHECKS: { key: string; label: string }[] = [
  { key: "identity", label: "Donor ID and blood group checked against the referral paperwork" },
  { key: "perfusion", label: "Perfusion uniform, effluent clear" },
  { key: "noTumour", label: "No macroscopic tumour found on inspection and palpation" },
  { key: "anatomyOk", label: "Anatomy and vessel lengths adequate for implantation" },
  { key: "damageOk", label: "No retrieval damage that prevents implantation" },
  { key: "photos", label: "Photographs taken of each surface" },
  { key: "packed", label: "Triple-bagged in preservation fluid on ice at 4 °C, labelled" },
  { key: "samples", label: "Blood, spleen, and lymph node samples sent with the organ for crossmatch" },
];

export function blankOrganReport(donorId: string, organ: OrganId): OrganReport {
  return {
    donorId,
    organ,
    surgeon: "",
    team: "",
    crossClampAt: "",
    perfusionFluid: PERFUSION_FLUIDS[organ][0],
    perfusionVolumeL: null,
    perfusionRoute: PERFUSION_ROUTES[organ][0],
    anatomy: Object.fromEntries(ANATOMY_FIELDS[organ].map((field) => [field.key, ""])),
    vessels: "",
    damage: "none",
    damageDetail: "",
    biopsy: false,
    biopsyResult: "",
    operativeNotes: "",
    photos: [],
    checklist: Object.fromEntries(SUITABILITY_CHECKS.map((check) => [check.key, false])),
    verdict: null,
    verdictReason: "",
    signedBy: "",
    signedAt: null,
    updatedAt: new Date().toISOString(),
  };
}

// ---------- Implant operative report ----------

export type CountRow = {
  key: string;
  item: string;
  initial: number;
  added: number;
  // Null until that count is done.
  closing: number | null;
  final: number | null;
};

export type MaterialRow = {
  id: string;
  category: string;
  item: string;
  spec: string;
  qty: number;
  lot: string;
};

export type Anastomosis = { name: string; technique: string; suture: string };

export const STAFF_TEAMS = ["Surgical", "Anaesthetic", "Scrub", "Additional specialty"] as const;
export type StaffTeam = (typeof STAFF_TEAMS)[number];
export type StaffMember = { id: string; team: StaffTeam; name: string; designation: string };

export type OperativeReport = {
  matchId: string;
  donorId: string;
  donorName: string;
  recipientId: string;
  recipientName: string;
  organ: OrganId;
  hospital: string;
  procedure: string;
  // The admin: everyone in theatre with designation, and the consultant overseeing care.
  staff: StaffMember[];
  consultant: string;
  startAt: string;
  endAt: string;
  surgeon: string;
  assistant: string;
  anaesthetist: string;
  scrubNurse: string;
  circulatingNurse: string;
  // The surgery and the reason.
  additionalProcedures: string;
  urgency: "Emergency" | "Elective";
  anaesthetic: string;
  indication: string;
  // The findings.
  postOpDiagnosis: string;
  difficulties: string;
  bloodLossType: "Estimated" | "Measured";
  // The procedure.
  position: string;
  prep: string;
  incision: string;
  steps: string;
  antibioticProphylaxis: string;
  energyModality: string;
  samples: string;
  // Time from taking the organ out of ice to reperfusion.
  implantWarmMinutes: number | null;
  anastomoses: Anastomosis[];
  bloodLossMl: number | null;
  transfusion: string;
  drains: string;
  findings: string;
  complications: string;
  closure: string;
  counts: CountRow[];
  countScrubSigned: string;
  countCircSigned: string;
  surgeonInformed: boolean;
  discrepancyAction: string;
  materials: MaterialRow[];
  // Post-operative instructions.
  specimens: string;
  pathologyUrgency: "Urgent" | "Routine" | "Not applicable";
  dvtProphylaxis: string;
  eras: string;
  removalTiming: string;
  analgesia: string;
  postOpAntibiotics: string;
  nutrition: string;
  monitoring: string;
  specialistInput: string;
  estimatedDischarge: string;
  followUp: string;
  // The sign-off. `surgeon` is the operating surgeon who signs.
  surgeonGrade: string;
  contact: string;
  status: "draft" | "completed";
  completedAt: string | null;
  updatedAt: string;
};

export const MATERIAL_CATEGORIES = ["Suture", "Haemostat", "Drain", "Preservation fluid", "Implant or device", "Blood product", "Other"];

export const PROCEDURES: Record<OrganId, string> = {
  heart: "Orthotopic heart transplant, bicaval technique",
  lung: "Bilateral sequential lung transplant",
  liver: "Orthotopic liver transplant, piggyback with caval preservation",
};

const ANASTOMOSES: Record<OrganId, Anastomosis[]> = {
  heart: [
    { name: "Left atrium", technique: "Continuous end-to-end", suture: "Prolene 3-0" },
    { name: "Inferior vena cava", technique: "Continuous end-to-end", suture: "Prolene 4-0" },
    { name: "Superior vena cava", technique: "Continuous end-to-end", suture: "Prolene 5-0" },
    { name: "Pulmonary artery", technique: "Continuous end-to-end", suture: "Prolene 4-0" },
    { name: "Aorta", technique: "Continuous end-to-end", suture: "Prolene 4-0" },
  ],
  lung: [
    { name: "Right main bronchus", technique: "Continuous membranous, interrupted cartilaginous", suture: "PDS 4-0" },
    { name: "Right pulmonary artery", technique: "Continuous end-to-end", suture: "Prolene 5-0" },
    { name: "Right left-atrial cuff", technique: "Continuous", suture: "Prolene 4-0" },
    { name: "Left main bronchus", technique: "Continuous membranous, interrupted cartilaginous", suture: "PDS 4-0" },
    { name: "Left pulmonary artery", technique: "Continuous end-to-end", suture: "Prolene 5-0" },
    { name: "Left left-atrial cuff", technique: "Continuous", suture: "Prolene 4-0" },
  ],
  liver: [
    { name: "Hepatic veins to recipient IVC (piggyback)", technique: "Continuous", suture: "Prolene 4-0" },
    { name: "Portal vein", technique: "Continuous end-to-end, growth factor", suture: "Prolene 6-0" },
    { name: "Hepatic artery", technique: "Interrupted end-to-end", suture: "Prolene 7-0" },
    { name: "Bile duct", technique: "Duct-to-duct, interrupted", suture: "PDS 6-0" },
  ],
};

// Countable items. Swabs are X-ray detectable and counted in packets.
const COUNT_ITEMS: { key: string; item: string; initial: number }[] = [
  { key: "raytec", item: "X-ray detectable swabs (10 × 10 cm)", initial: 20 },
  { key: "packs", item: "Abdominal packs (large swabs)", initial: 10 },
  { key: "peanuts", item: "Peanut and pledget dissectors", initial: 10 },
  { key: "patties", item: "Patties", initial: 5 },
  { key: "needles", item: "Suture needles", initial: 0 },
  { key: "blades", item: "Scalpel blades", initial: 3 },
  { key: "hypo", item: "Hypodermic needles", initial: 2 },
  { key: "loops", item: "Vessel loops and slings", initial: 4 },
  { key: "bulldogs", item: "Bulldog clamps", initial: 6 },
  { key: "instruments", item: "Instruments (per tray list)", initial: 86 },
];

const MATERIALS: Record<OrganId, Omit<MaterialRow, "id">[]> = {
  heart: [
    { category: "Suture", item: "Prolene", spec: "3-0", qty: 2, lot: "" },
    { category: "Suture", item: "Prolene", spec: "4-0", qty: 4, lot: "" },
    { category: "Suture", item: "Prolene", spec: "5-0", qty: 2, lot: "" },
    { category: "Suture", item: "Teflon felt pledgets", spec: "", qty: 6, lot: "" },
    { category: "Suture", item: "Sternal wires", spec: "No. 6", qty: 7, lot: "" },
    { category: "Drain", item: "Chest drains", spec: "28 Fr", qty: 3, lot: "" },
    { category: "Implant or device", item: "Temporary epicardial pacing wires", spec: "", qty: 2, lot: "" },
    { category: "Haemostat", item: "Oxidised cellulose (Surgicel)", spec: "", qty: 2, lot: "" },
    { category: "Blood product", item: "Packed red cells", spec: "units", qty: 2, lot: "" },
  ],
  lung: [
    { category: "Suture", item: "PDS", spec: "4-0", qty: 4, lot: "" },
    { category: "Suture", item: "Prolene", spec: "4-0", qty: 2, lot: "" },
    { category: "Suture", item: "Prolene", spec: "5-0", qty: 4, lot: "" },
    { category: "Drain", item: "Chest drains", spec: "28 Fr", qty: 4, lot: "" },
    { category: "Haemostat", item: "Fibrin sealant", spec: "4 mL", qty: 2, lot: "" },
    { category: "Preservation fluid", item: "Perfadex Plus", spec: "L", qty: 2, lot: "" },
    { category: "Blood product", item: "Packed red cells", spec: "units", qty: 2, lot: "" },
  ],
  liver: [
    { category: "Suture", item: "Prolene", spec: "4-0", qty: 2, lot: "" },
    { category: "Suture", item: "Prolene", spec: "6-0", qty: 2, lot: "" },
    { category: "Suture", item: "Prolene", spec: "7-0", qty: 2, lot: "" },
    { category: "Suture", item: "PDS", spec: "6-0", qty: 2, lot: "" },
    { category: "Haemostat", item: "Oxidised cellulose (Surgicel)", spec: "", qty: 3, lot: "" },
    { category: "Haemostat", item: "Fibrin sealant", spec: "4 mL", qty: 1, lot: "" },
    { category: "Drain", item: "Abdominal drains", spec: "20 Fr", qty: 2, lot: "" },
    { category: "Preservation fluid", item: "UW solution (back-table flush)", spec: "L", qty: 1, lot: "" },
    { category: "Blood product", item: "Packed red cells", spec: "units", qty: 4, lot: "" },
    { category: "Blood product", item: "Fresh frozen plasma", spec: "units", qty: 4, lot: "" },
  ],
};

export function blankOperativeReport(base: {
  matchId: string;
  donorId: string;
  donorName: string;
  recipientId: string;
  recipientName: string;
  organ: OrganId;
  hospital: string;
}): OperativeReport {
  return {
    ...base,
    procedure: PROCEDURES[base.organ],
    staff: [
      { id: crypto.randomUUID(), team: "Surgical", name: "", designation: "Consultant transplant surgeon" },
      { id: crypto.randomUUID(), team: "Surgical", name: "", designation: "Associate consultant" },
      { id: crypto.randomUUID(), team: "Anaesthetic", name: "", designation: "Consultant anaesthetist" },
      { id: crypto.randomUUID(), team: "Scrub", name: "", designation: "Scrub nurse" },
      { id: crypto.randomUUID(), team: "Scrub", name: "", designation: "Circulating nurse" },
      ...(base.organ === "liver" ? [] : [{ id: crypto.randomUUID(), team: "Additional specialty" as const, name: "", designation: "Perfusionist (cardiopulmonary bypass)" }]),
    ],
    ...OPERATIVE_DEFAULTS(base.organ),
    startAt: "",
    endAt: "",
    surgeon: "",
    assistant: "",
    anaesthetist: "",
    scrubNurse: "",
    circulatingNurse: "",
    implantWarmMinutes: null,
    anastomoses: ANASTOMOSES[base.organ].map((row) => ({ ...row })),
    bloodLossMl: null,
    transfusion: "",
    drains: "",
    findings: "",
    complications: "None",
    closure: "",
    counts: COUNT_ITEMS.map((row) => ({ ...row, added: 0, closing: null, final: null })),
    countScrubSigned: "",
    countCircSigned: "",
    surgeonInformed: false,
    discrepancyAction: "",
    materials: MATERIALS[base.organ].map((row) => ({ ...row, id: crypto.randomUUID() })),
    status: "draft",
    completedAt: null,
    updatedAt: new Date().toISOString(),
  };
}

// Fields added after the first version of the report. Older saved reports pick these up when read.
function OPERATIVE_DEFAULTS(organ: OrganId) {
  return {
    additionalProcedures: "",
    urgency: "Emergency" as const,
    anaesthetic: "",
    indication: "",
    postOpDiagnosis: "",
    difficulties: "",
    bloodLossType: "Estimated" as const,
    position: POSITIONS[organ],
    prep: "",
    incision: "",
    steps: "",
    antibioticProphylaxis: "",
    energyModality: "",
    samples: "",
    specimens: "",
    pathologyUrgency: "Routine" as const,
    dvtProphylaxis: "",
    eras: "",
    removalTiming: "",
    analgesia: "",
    postOpAntibiotics: "",
    nutrition: "",
    monitoring: "",
    specialistInput: "",
    estimatedDischarge: "",
    followUp: "",
    surgeonGrade: "",
    contact: "",
    consultant: "",
  };
}

const POSITIONS: Record<OrganId, string> = {
  heart: "Supine, arms tucked",
  lung: "Supine, arms abducted on arm boards",
  liver: "Supine, arms abducted",
};

export function normalizeOperativeReport(report: OperativeReport): OperativeReport {
  const merged = { ...OPERATIVE_DEFAULTS(report.organ), ...report };
  if (!Array.isArray(report.staff)) {
    // First-version reports kept single names. Move them into the staff list.
    const legacy: [StaffTeam, string, string][] = [
      ["Surgical", report.surgeon, "Operating surgeon"],
      ["Surgical", report.assistant, "Assistant"],
      ["Anaesthetic", report.anaesthetist, "Anaesthetist"],
      ["Scrub", report.scrubNurse, "Scrub nurse"],
      ["Scrub", report.circulatingNurse, "Circulating nurse"],
    ];
    merged.staff = legacy.map(([team, name, designation]) => ({ id: crypto.randomUUID(), team, name: name ?? "", designation }));
  }
  return merged;
}

export type CountState = "pending" | "correct" | "discrepancy";

export function countState(row: CountRow): CountState {
  if (row.closing === null || row.final === null) return "pending";
  const expected = row.initial + row.added;
  return row.closing === expected && row.final === expected ? "correct" : "discrepancy";
}

export function countSummary(rows: CountRow[]): { pending: number; correct: number; discrepancy: number } {
  const summary = { pending: 0, correct: 0, discrepancy: 0 };
  for (const row of rows) summary[countState(row)] += 1;
  return summary;
}

// What still stops the report from being completed.
export function operativeGaps(report: OperativeReport): string[] {
  const gaps: string[] = [];
  if (!report.staff.some((member) => member.team === "Surgical" && member.name.trim())) gaps.push("Name the surgical team.");
  if (!report.indication.trim()) gaps.push("Record the indication for the procedure.");
  if (!report.surgeon.trim()) gaps.push("Sign off: print the operating surgeon's name.");
  if (!report.startAt || !report.endAt) gaps.push("Record knife-to-skin and closure times.");
  const summary = countSummary(report.counts);
  if (summary.pending) gaps.push(`${summary.pending} count rows still need closing and final counts.`);
  if (summary.discrepancy && !report.discrepancyAction.trim())
    gaps.push("A count does not reconcile. Record the action taken (search, X-ray) before completing.");
  if (!report.countScrubSigned.trim() || !report.countCircSigned.trim()) gaps.push("Scrub and circulating nurse must sign the count.");
  if (!report.surgeonInformed) gaps.push("Confirm the surgeon was told the count result.");
  return gaps;
}

// ---------- Post-operative progress notes ----------

// Layout follows the ward post-op progress note form: observations, general signs, fluid
// balance and outputs, progress, systems examination, investigations, IV fluids for the next
// 24 hours, orders, SIL/VSIL status, where the patient goes, discharge, and signature.
// Graft function and immunosuppression are the transplant additions.

export type NoteStatus = "awaiting_review" | "co_signed" | "returned";

export const NOTE_STATUS_LABELS: Record<NoteStatus, string> = {
  awaiting_review: "Awaiting attending review",
  co_signed: "Co-signed by attending",
  returned: "Returned with comments",
};

export type IvFluidRow = { id: string; fluid: string; volumeMl: string; additive: string; dose: string; rate: string };

export const PAIN_OPTIONS = ["Adequate", "Satisfactory", "Inadequate"];
export const VOMITING_OPTIONS = ["Nil", "Nausea", "Vomiting"];
export const CONSCIOUSNESS_OPTIONS = ["Alert", "Drowsy", "Irritable"];
export const SIL_OPTIONS = [
  { value: "Normal", label: "Normal" },
  { value: "SIL", label: "SIL (serious illness list)" },
  { value: "VSIL", label: "VSIL (very serious illness list)" },
];
export const SHIFT_OPTIONS = ["Stay", "Ward", "ITC", "Post-op ITC"];

export type ProgressNote = {
  id: string;
  matchId: string;
  recipientId: string;
  recipientName: string;
  organ: OrganId;
  writtenAt: string;
  postOpDay: number;
  author: string;
  authorRole: string;
  vitals: Record<string, string>;
  // General signs.
  pallor: boolean;
  cyanosis: boolean;
  jaundice: boolean;
  consciousness: string;
  generalOther: string;
  // Fluid balance and outputs.
  intakeMl: string;
  outputMl: string;
  outputs: Record<string, string>;
  progress: string;
  painControl: string;
  vomiting: string;
  chest: string;
  abdomen: string;
  cvs: string;
  cns: string;
  stools: string;
  wound: string;
  investigations: string;
  labs: Record<string, string>;
  graft: Record<string, string>;
  immunosuppression: string;
  ivFluids: IvFluidRow[];
  orders: string;
  silStatus: string;
  shiftTo: string;
  discharge: string;
  sickLeave: string;
  status: NoteStatus;
  attending: string;
  attendingComment: string;
  reviewedAt: string | null;
};

export type TextField = { key: string; label: string; placeholder?: string };

export const VITAL_FIELDS: TextField[] = [
  { key: "hr", label: "Pulse", placeholder: "/min" },
  { key: "temp", label: "Temp", placeholder: "°C" },
  { key: "rr", label: "RR", placeholder: "/min" },
  { key: "bp", label: "BP", placeholder: "mmHg" },
  { key: "gcs", label: "GCS", placeholder: "/15" },
  { key: "spo2", label: "SpO₂", placeholder: "%" },
];

export const OUTPUT_FIELDS: TextField[] = [
  { key: "urine", label: "Urine", placeholder: "mL" },
  { key: "ng", label: "NG", placeholder: "mL" },
  { key: "drain1", label: "Drain 1", placeholder: "mL, character" },
  { key: "drain2", label: "Drain 2", placeholder: "mL, character" },
  { key: "drain3", label: "Drain 3", placeholder: "mL, character" },
];

export const LAB_FIELDS: TextField[] = [
  { key: "hb", label: "Hb", placeholder: "g/dL" },
  { key: "wcc", label: "WCC", placeholder: "×10⁹/L" },
  { key: "plt", label: "Platelets", placeholder: "×10⁹/L" },
  { key: "creat", label: "Creatinine", placeholder: "µmol/L" },
  { key: "k", label: "K⁺", placeholder: "mmol/L" },
  { key: "tac", label: "Tacrolimus trough", placeholder: "µg/L" },
];

export const GRAFT_FIELDS: Record<OrganId, TextField[]> = {
  liver: [
    { key: "alt", label: "ALT", placeholder: "U/L" },
    { key: "bili", label: "Bilirubin", placeholder: "µmol/L" },
    { key: "inr", label: "INR" },
    { key: "lactate", label: "Lactate", placeholder: "mmol/L" },
    { key: "doppler", label: "Doppler: HA and PV flow", placeholder: "e.g. HA RI 0.6, PV patent" },
  ],
  heart: [
    { key: "inotropes", label: "Inotropes", placeholder: "e.g. milrinone 0.375" },
    { key: "rhythm", label: "Rhythm / pacing", placeholder: "e.g. sinus, AAI 90" },
    { key: "echo", label: "Echo LVEF / RV", placeholder: "e.g. 60%, RV mild impairment" },
    { key: "cvp", label: "CVP / CI", placeholder: "mmHg, L/min/m²" },
    { key: "biopsy", label: "Endomyocardial biopsy", placeholder: "ISHLT grade, when done" },
  ],
  lung: [
    { key: "pf", label: "P/F ratio", placeholder: "mmHg" },
    { key: "vent", label: "Ventilation", placeholder: "e.g. extubated, 2 L NC" },
    { key: "pgd", label: "PGD grade (ISHLT)", placeholder: "0 to 3" },
    { key: "cxr", label: "Chest X-ray", placeholder: "e.g. clear, mild right infiltrate" },
    { key: "bronch", label: "Bronchoscopy", placeholder: "anastomoses, secretions" },
  ],
};

export function blankIvRow(): IvFluidRow {
  return { id: crypto.randomUUID(), fluid: "", volumeMl: "", additive: "", dose: "", rate: "" };
}

type LegacyNote = Partial<ProgressNote> & { subjective?: string; examination?: string; assessment?: string; plan?: string };

const NOTE_DEFAULTS = {
  vitals: {},
  pallor: false,
  cyanosis: false,
  jaundice: false,
  consciousness: "Alert",
  generalOther: "",
  intakeMl: "",
  outputMl: "",
  outputs: {},
  progress: "",
  painControl: "",
  vomiting: "",
  chest: "",
  abdomen: "",
  cvs: "",
  cns: "",
  stools: "",
  wound: "",
  investigations: "",
  labs: {},
  graft: {},
  immunosuppression: "",
  ivFluids: [] as IvFluidRow[],
  orders: "",
  silStatus: "Normal",
  shiftTo: "Stay",
  discharge: "",
  sickLeave: "",
};

// Notes written before the ward-form layout used SOAP headings. Their text moves into the
// matching boxes: subjective and assessment into Progress, examination into Other, plan into Orders.
export function normalizeProgressNote(note: ProgressNote): ProgressNote {
  const legacy = note as LegacyNote;
  const merged = { ...NOTE_DEFAULTS, ...note } as ProgressNote;
  if (legacy.subjective || legacy.assessment) {
    merged.progress = merged.progress || [legacy.subjective, legacy.assessment && `Assessment: ${legacy.assessment}`].filter(Boolean).join(" ");
  }
  if (legacy.examination && !merged.generalOther) merged.generalOther = legacy.examination;
  if (legacy.plan && !merged.orders) merged.orders = legacy.plan;
  return merged;
}

export function blankProgressNote(base: Pick<ProgressNote, "matchId" | "recipientId" | "recipientName" | "organ" | "postOpDay">): ProgressNote {
  return {
    ...NOTE_DEFAULTS,
    ...base,
    id: crypto.randomUUID(),
    writtenAt: new Date().toISOString(),
    author: "",
    authorRole: "",
    vitals: {},
    outputs: {},
    labs: {},
    graft: {},
    ivFluids: [blankIvRow()],
    status: "awaiting_review",
    attending: "",
    attendingComment: "",
    reviewedAt: null,
  };
}

export function postOpDay(report: OperativeReport | null, at: Date = new Date()): number {
  const start = report?.endAt || report?.startAt || report?.completedAt;
  if (!start) return 0;
  const startDay = new Date(start);
  startDay.setHours(0, 0, 0, 0);
  const today = new Date(at);
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - startDay.getTime()) / 86400000));
}

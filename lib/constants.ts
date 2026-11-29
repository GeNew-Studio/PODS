import type {
  BloodType,
  Cluster,
  DonationPathway,
  Donor,
  Ethnicity,
  OutcomeStatus,
  PerfusionDevice,
  Rhesus,
  Serology,
  SerologyResult,
} from "@/lib/types";

export const CLUSTERS: Cluster[] = [
  "Hong Kong West",
  "Hong Kong East",
  "Kowloon Central",
  "Kowloon East",
  "Kowloon West",
  "New Territories East",
  "New Territories West",
];

export const BLOOD_TYPES: BloodType[] = ["O", "A", "B", "AB"];

// ABO group with Rhesus (D) status, shown as A+, A-, and so on. Matching stays ABO-based:
// solid-organ allocation does not gate on Rhesus status, so Rh is recorded and displayed only.
export const BLOOD_GROUPS: string[] = BLOOD_TYPES.flatMap((abo) => [`${abo}+`, `${abo}-`]);

export function bloodLabel(item: { bloodType: BloodType; rhesus?: Rhesus }): string {
  return `${item.bloodType}${item.rhesus === "neg" ? "-" : "+"}`;
}

export function parseBloodGroup(value: string): { bloodType: BloodType; rhesus: Rhesus } {
  const match = /^(O|A|B|AB)([+-])$/.exec(value.trim());
  if (!match) throw new Error("Blood group must include the Rhesus status, for example A+ or O-.");
  return { bloodType: match[1] as BloodType, rhesus: match[2] === "-" ? "neg" : "pos" };
}

export const SEROLOGY_RESULTS: { value: SerologyResult; label: string; short: string }[] = [
  { value: "neg", label: "Negative", short: "Neg" },
  { value: "pos", label: "Positive", short: "Pos" },
  { value: "nd", label: "Not done / pending", short: "N/D" },
];

export function serologyShort(value: SerologyResult): string {
  return SEROLOGY_RESULTS.find((item) => item.value === value)?.short ?? "N/D";
}

// Order and headings follow the HA Heart Transplant Registry waiting list.
export const SEROLOGY_TESTS: { key: Exclude<keyof Serology, "antiHbsTitre">; label: string; heading: [string, string] }[] = [
  { key: "hbsag", label: "HBsAg", heading: ["HBsAg", ""] },
  { key: "antiHcv", label: "Anti-HCV", heading: ["Anti-", "HCV"] },
  { key: "antiHiv", label: "Anti-HIV", heading: ["Anti-", "HIV"] },
  { key: "cmvIgg", label: "CMV IgG", heading: ["CMV", "IgG"] },
  { key: "ebvIgg", label: "EBV IgG", heading: ["EBV", "IgG"] },
  { key: "antiHbs", label: "Anti-HBs", heading: ["Anti-HBs", ""] },
  { key: "antiHbc", label: "Anti-HBc", heading: ["Anti-", "HBc"] },
  { key: "hbeag", label: "HBeAg", heading: ["HBeAg", ""] },
];

export const EMPTY_SEROLOGY: Serology = {
  hbsag: "nd",
  antiHcv: "nd",
  antiHiv: "nd",
  cmvIgg: "nd",
  ebvIgg: "nd",
  antiHbs: "nd",
  antiHbsTitre: null,
  antiHbc: "nd",
  hbeag: "nd",
};

export const PERFUSION_DEVICES: { value: PerfusionDevice; label: string }[] = [
  { value: "none", label: "None" },
  { value: "ocs", label: "Ex-vivo normothermic heart perfusion" },
  { value: "evlp", label: "Ex-vivo lung perfusion" },
  { value: "organox", label: "Normothermic machine perfusion, liver (OrganOx)" },
  { value: "hmp", label: "Hypothermic oxygenated machine perfusion, liver (HOPE)" },
];

export const MEDICINES = [
  "Blood pressure",
  "Statin",
  "Diabetes",
  "Thyroid",
  "Antidepressant",
  "Inhaler",
  "Reflux",
  "Pain relief",
  "Blood thinner",
  "Anti-seizure",
  "Opioid replacement",
  "Chemotherapy",
  "Immunosuppressant",
];

export const IMPLANT_HOSPITAL = "Queen Mary Hospital";

// NHSBT offering time for named-patient offers (POL196 2.5.1 liver, POL228 section 12 heart).
export const RESPONSE_MINUTES = 45;
export const LISTING_CENTRE = "Grantham Hospital";

// Specific causes of death. DBD causes lead to brainstem death. DCD causes are the
// Maastricht category III pathway (planned withdrawal of life-sustaining treatment),
// which is not yet practised in Hong Kong.
export const CAUSES_OF_DEATH: { value: string; pathway: DonationPathway }[] = [
  { value: "Spontaneous intracerebral haemorrhage (hypertensive)", pathway: "DBD" },
  { value: "Aneurysmal subarachnoid haemorrhage", pathway: "DBD" },
  { value: "Traumatic brain injury – road traffic collision", pathway: "DBD" },
  { value: "Traumatic brain injury – fall from height", pathway: "DBD" },
  { value: "Traumatic brain injury – assault", pathway: "DBD" },
  { value: "Hypoxic-ischaemic brain injury after cardiac arrest", pathway: "DBD" },
  { value: "Hypoxic brain injury after hanging", pathway: "DBD" },
  { value: "Hypoxic brain injury after drowning", pathway: "DBD" },
  { value: "Acute ischaemic stroke with malignant cerebral oedema", pathway: "DBD" },
  { value: "Cerebral venous sinus thrombosis", pathway: "DBD" },
  { value: "Primary brain tumour – non-metastatic", pathway: "DBD" },
  { value: "Withdrawal of life-sustaining treatment – non-survivable brain injury", pathway: "DCD" },
  { value: "Withdrawal of life-sustaining treatment – end-stage respiratory failure", pathway: "DCD" },
  { value: "Withdrawal of life-sustaining treatment – high cervical spinal cord injury", pathway: "DCD" },
];

export const PATHWAY_LABELS: Record<DonationPathway, string> = {
  DBD: "DBD – donation after brainstem death",
  DCD: "DCD – donation after circulatory death",
};

export const DCD_NOTE = "DCD is not yet practised in Hong Kong. Recorded for classification only; it is not allocated.";

// Census-style ethnicity groups used in Hong Kong.
export const ETHNICITIES: { value: Ethnicity; label: string }[] = [
  { value: "chinese", label: "Chinese" },
  { value: "filipino", label: "Filipino" },
  { value: "indonesian", label: "Indonesian" },
  { value: "south_asian", label: "South Asian" },
  { value: "other_asian", label: "Other Asian" },
  { value: "white", label: "White" },
  { value: "mixed_other", label: "Mixed or other" },
];

export const OUTCOMES: { value: OutcomeStatus; label: string }[] = [
  { value: "waiting", label: "Active – waiting" },
  { value: "suspended", label: "Suspended – temporarily unfit" },
  { value: "transplanted", label: "Transplanted" },
  { value: "removed_deteriorated", label: "Removed – too unwell" },
  { value: "removed_improved", label: "Removed – condition improved" },
  { value: "died_waiting", label: "Died while waiting" },
];

// Patients with these outcomes have left the active list and are kept in the Historical list for record keeping.
export const HISTORICAL_OUTCOMES: OutcomeStatus[] = ["transplanted", "removed_deteriorated", "removed_improved", "died_waiting"];

export function isHistorical(outcome: OutcomeStatus): boolean {
  return HISTORICAL_OUTCOMES.includes(outcome);
}

export function ethnicityLabel(value: Ethnicity): string {
  return ETHNICITIES.find((item) => item.value === value)?.label ?? "Not recorded";
}

export function outcomeLabel(value: OutcomeStatus): string {
  return OUTCOMES.find((item) => item.value === value)?.label ?? value;
}

export function pathwayOf(donor: Pick<Donor, "circulatoryDeath">): DonationPathway {
  return donor.circulatoryDeath ? "DCD" : "DBD";
}

export function causePathway(cause: string): DonationPathway | null {
  return CAUSES_OF_DEATH.find((item) => item.value === cause)?.pathway ?? null;
}

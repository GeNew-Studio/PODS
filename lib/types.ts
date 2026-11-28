export type OrganId = "heart" | "lung" | "liver";

export type BloodType = "O" | "A" | "B" | "AB";

export type Rhesus = "pos" | "neg";

// Serology result. "nd" means not done or not yet reported.
export type SerologyResult = "pos" | "neg" | "nd";

// Pre-transplant serology in the column order of the HA Heart Transplant Registry waiting list.
export type Serology = {
  hbsag: SerologyResult;
  antiHcv: SerologyResult;
  antiHiv: SerologyResult;
  cmvIgg: SerologyResult;
  ebvIgg: SerologyResult;
  antiHbs: SerologyResult;
  // Anti-HBs titre in mIU/mL when reported. Null when not recorded.
  antiHbsTitre: number | null;
  antiHbc: SerologyResult;
  hbeag: SerologyResult;
};

export type Cluster =
  | "Hong Kong West"
  | "Hong Kong East"
  | "Kowloon Central"
  | "Kowloon East"
  | "Kowloon West"
  | "New Territories East"
  | "New Territories West";

export type AlcoholUse = "none" | "social" | "heavy";

export type PerfusionDevice = "none" | "ocs" | "evlp" | "organox" | "hmp";

export type CancerStatus = "none" | "remission" | "active";

export type FunctionalStatus = "good" | "fair" | "poor";

export type DonorStatus = "offered" | "accepted";

export type DonationPathway = "DBD" | "DCD";

export type Ethnicity =
  | "chinese"
  | "filipino"
  | "indonesian"
  | "south_asian"
  | "other_asian"
  | "white"
  | "mixed_other";

export type OutcomeStatus =
  | "waiting"
  | "suspended"
  | "transplanted"
  | "removed_deteriorated"
  | "removed_improved"
  | "died_waiting";

export type DocumentKind = "family_consent" | "cause_of_death" | "recipient_consent";

export type DecisionStatus = "offered" | "accepted" | "declined";

export type Profile = Record<string, string | number | boolean>;

export type Donor = {
  id: string;
  organ: OrganId;
  name: string;
  sex: "male" | "female";
  ethnicity: Ethnicity;
  age: number;
  heightCm: number;
  weightKg: number;
  bloodType: BloodType;
  rhesus: Rhesus;
  hlaAntigens: string[];
  hlaComplete: boolean;
  causeOfDeath: string;
  lymphNodeMetastasis: boolean;
  medicines: string[];
  alcohol: AlcoholUse;
  hospital: string;
  cluster: Cluster;
  coldIschaemicHours: number;
  warmIschaemicMinutes: number;
  perfusionDevice: PerfusionDevice;
  expectedOperativeHours: number;
  brainDead: boolean;
  familyConsent: boolean;
  circulatoryDeath: boolean;
  hiv: boolean;
  cjd: boolean;
  uncontrolledSepsis: boolean;
  metastaticCancer: boolean;
  melanomaHistory: boolean;
  choriocarcinomaHistory: boolean;
  primaryBrainTumour: boolean;
  hepatitisCarrier: boolean;
  highDoseSteroids: boolean;
  profile: Profile;
  status: DonorStatus;
};

export type Recipient = {
  id: string;
  organ: OrganId;
  name: string;
  sex: "male" | "female";
  ethnicity: Ethnicity;
  age: number;
  heightCm: number;
  weightKg: number;
  bloodType: BloodType;
  rhesus: Rhesus;
  // Registry name parts. The registry lists patients as SURNAME, GIVEN NAMES.
  // `name` is kept as "Given names Surname" for the rest of the app.
  surname: string;
  givenNames: string;
  // Hong Kong Identity Card number, stored as A123456(7).
  hkid: string;
  hlaAntigens: string[];
  unacceptableAntigens: string[];
  hlaComplete: boolean;
  cpra: number;
  serology: Serology;
  donorSpecificAntibody: SerologyResult;
  // Antibody specificity when DSA is positive, for example "DQ7".
  dsaDetail: string;
  // ISO dates (YYYY-MM-DD). Registration is the referral to the registry; on list is activation on the waiting list.
  registrationDate: string;
  onListDate: string;
  // Set when the patient leaves the active list (transplanted, removed, or died). Null while on the list.
  removedDate: string | null;
  removalReason: string;
  // Derived from onListDate (to removedDate for historical patients).
  daysWaiting: number;
  cancerStatus: CancerStatus;
  clinicalBackground: string;
  kidneyDisease: boolean;
  liverDisease: boolean;
  functionalStatus: FunctionalStatus;
  hospital: string;
  cluster: Cluster;
  profile: Profile;
  outcome: OutcomeStatus;
  // Derived from outcome: only "waiting" patients are matched.
  active: boolean;
};

export type FactorGroup = "compatibility" | "survival" | "logistics";

export type Factor = {
  key: string;
  group: FactorGroup;
  label: string;
  donorValue: string;
  recipientValue: string;
  rule: string;
  points: number;
  max: number;
};

export type ScoreResult = {
  eligible: boolean;
  reasons: string[];
  score: number;
  subtotals: {
    compatibility: number;
    survival: number;
    logistics: number;
  };
  factors: Factor[];
  steering: string | null;
  urgencyPoints: number;
  daysWaiting: number;
  clusterRank: number;
  qualityIndex: number;
  urgencyLabel: string;
  // NHS-style offering order. Lower tier is offered first. Inside a tier, a lower
  // bgPriority is offered first, then a higher sortKey (time waiting in the tier, or
  // the PODS score where the policy leaves the choice to the centre).
  tier: number;
  tierLabel: string;
  bgPriority: number;
  sortKey: number;
  sortBasis: "waiting" | "score";
};

export type QualityReport = {
  value: number;
  lines: { label: string; detail: string }[];
};

export type RankedRow = {
  recipientId: string;
  recipientName: string;
  hospital: string;
  cluster: string;
  bloodType: string;
  urgencyLabel: string;
  score: number;
  mismatch: number;
  subtotals: ScoreResult["subtotals"];
  factors: Factor[];
  steering: string | null;
  qualityIndex: number;
  daysWaiting: number;
  tierLabel?: string;
  sortBasis?: "waiting" | "score";
};

export type ExclusionRow = {
  recipientId: string;
  recipientName: string;
  reasons: string[];
};

export type MatchRecord = {
  id: string;
  donorId: string;
  donorName: string;
  organ: OrganId;
  createdAt: string;
  qualityIndex: number;
  qualityLines: { label: string; detail: string }[];
  donorBlock: string[];
  eligible: RankedRow[];
  top: RankedRow[];
  excluded: ExclusionRow[];
  offeredRecipientId: string | null;
  decisionStatus: DecisionStatus | null;
  decisionNote: string;
  // When the current offer was made, and when it was accepted or declined.
  offeredAt?: string | null;
  decidedAt?: string | null;
};

export type ClinicalDocument = {
  id: string;
  kind: DocumentKind;
  title: string;
  donorId: string;
  donorName: string;
  organ: OrganId;
  hospital: string;
  causeOfDeath: string;
  donationPathway: DonationPathway;
  donorBlood: string;
  recipientId: string | null;
  recipientName: string | null;
  recipientBlood: string | null;
  matchId: string | null;
  score: number | null;
  mismatch: number | null;
  createdAt: string;
  signedFileName: string | null;
  signedStoredName: string | null;
};

export type FieldDef = {
  key: string;
  label: string;
  type: "number" | "text" | "select" | "boolean" | "date";
  options?: { value: string; label: string }[];
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  help?: string;
};

export type ActionState = { error?: string; redirectTo?: string } | null;

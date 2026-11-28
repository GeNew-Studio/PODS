export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function bmi(heightCm: number, weightKg: number): number {
  const metres = heightCm / 100;
  if (metres <= 0) return 0;
  return round1(weightKg / (metres * metres));
}

export function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-HK", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function num(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function flag(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "yes" || value === "true";
}

export function antigenList(value: string): string[] {
  return value
    .split(",")
    .map((part) => part.trim().toUpperCase())
    .filter(Boolean);
}

export function titleCase(value: string): string {
  return value.replaceAll("_", " ");
}

// Body surface area by the Mosteller formula, in m2, to 2 decimal places.
export function bsa(heightCm: number, weightKg: number): number {
  if (heightCm <= 0 || weightKg <= 0) return 0;
  return Math.round(Math.sqrt((heightCm * weightKg) / 3600) * 100) / 100;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Today's date in Hong Kong as YYYY-MM-DD.
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Hong_Kong" }).format(now);
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  return new Date(date.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  if (!isIsoDate(fromIso) || !isIsoDate(toIso)) return 0;
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / DAY_MS);
}

// DD/MM/YYYY, as on the HA registry print-out.
export function formatDate(iso: string | null | undefined): string {
  if (!iso || !isIsoDate(iso)) return "—";
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

// Hong Kong Identity Card: one or two letters, six digits, and a check digit (0-9 or A).
export function normalizeHkid(value: string): string | null {
  const compact = value.toUpperCase().replace(/[\s()]/g, "");
  const match = /^([A-Z]{1,2})(\d{6})([0-9A])$/.exec(compact);
  if (!match) return null;
  const [, letters, digits, check] = match;
  if (hkidCheckDigit(letters, digits) !== check) return null;
  return `${letters}${digits}(${check})`;
}

export function hkidCheckDigit(letters: string, digits: string): string {
  const chars = (letters.length === 1 ? ` ${letters}` : letters) + digits;
  let sum = 0;
  for (let index = 0; index < 8; index++) {
    const char = chars[index];
    const value = char === " " ? 36 : /[A-Z]/.test(char) ? char.charCodeAt(0) - 55 : Number(char);
    sum += value * (9 - index);
  }
  const check = (11 - (sum % 11)) % 11;
  return check === 10 ? "A" : String(check);
}

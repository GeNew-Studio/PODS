"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { PageIntro, Panel } from "@/components/ui";
import { SEROLOGY_TESTS, bloodLabel, isHistorical, outcomeLabel, serologyShort } from "@/lib/constants";
import { useData } from "@/lib/client";
import { listDonors, listMatches, listRecipients } from "@/lib/db";
import { bsa, formatDate } from "@/lib/format";
import { heartHaemodynamics } from "@/lib/organs/heart";
import { getOrgan, isOrganId } from "@/lib/organs/registry";
import type { Donor, OrganId, OutcomeStatus, Recipient } from "@/lib/types";

// The active list follows the Hospital Authority Heart Transplant Registry waiting list, with its exact
// headings and column order. Liver and lung use the same shared columns without the heart catheter
// haemodynamics. Patients who leave the list (transplanted, removed, or died) move to the Historical list.

export default function WaitlistPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading waiting list…</p>}>
      <Waitlist />
    </Suspense>
  );
}

const ORGAN_ORDER: OrganId[] = ["heart", "liver", "lung"];

function Waitlist() {
  const params = useSearchParams();
  const queryOrgan = params.get("organ");
  const organ = queryOrgan && isOrganId(queryOrgan) ? queryOrgan : undefined;
  const historical = params.get("list") === "historical";
  // Report reference in the HA style, WLyyyymmdd-hhmmss, fixed when the page opens.
  const [reportId] = useState(() => reportReference(new Date()));
  const data = useData(`waitlist:${organ ?? "all"}`, () =>
    Promise.all([listRecipients(organ), listMatches(), listDonors()]),
  );
  if (!data) return <p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading waiting list…</p>;
  const [recipients, matches, donors] = data;
  const organs = organ ? [organ] : ORGAN_ORDER;
  const query = (next: { organ?: OrganId; historical?: boolean }) => {
    const search = new URLSearchParams();
    if (next.organ) search.set("organ", next.organ);
    if (next.historical) search.set("list", "historical");
    const text = search.toString();
    return text ? `/waitlist?${text}` : "/waitlist";
  };

  return (
    <main className="mx-auto max-w-[1920px] space-y-4 px-4 py-6">
      <PageIntro
        title={historical ? "Historical patients" : "Waiting list"}
        text={
          historical
            ? "Patients removed from the active list, kept for record keeping: transplanted, removed as too unwell, removed as improved, or died while waiting."
            : "Active list in the HA Heart Transplant Registry format. Active and suspended patients are listed. Only Active patients are included in a new match."
        }
        action={
          <Link href="/waitlist/new" className="rounded bg-[#0c6b66] px-3 py-2 text-sm font-medium text-white">
            Add patient
          </Link>
        }
      />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Filter href={query({ organ })} label="Active list" active={!historical} />
        <Filter href={query({ organ, historical: true })} label="Historical" active={historical} />
        <span className="mx-2 h-5 w-px bg-[#d5e0de]" aria-hidden />
        <Filter href={query({ historical })} label="All organs" active={!organ} />
        {ORGAN_ORDER.map((item) => (
          <Filter key={item} href={query({ organ: item, historical })} label={getOrgan(item).label} active={organ === item} />
        ))}
      </div>
      {historical ? (
        <HistoricalList recipients={recipients} matches={matches} donors={donors} />
      ) : (
        organs.map((item) => (
          <ActiveList key={item} organ={item} reportId={reportId} recipients={recipients.filter((row) => row.organ === item)} />
        ))
      )}
    </main>
  );
}

function ActiveList({ organ, reportId, recipients }: { organ: OrganId; reportId: string; recipients: Recipient[] }) {
  const organModule = getOrgan(organ);
  const isHeart = organ === "heart";
  // Active before suspended, then longest on the list first.
  const rows = recipients
    .filter((item) => !isHistorical(item.outcome))
    .sort(
      (a, b) =>
        Number(a.outcome !== "waiting") - Number(b.outcome !== "waiting") ||
        a.onListDate.localeCompare(b.onListDate) ||
        a.surname.localeCompare(b.surname),
    );
  return (
    <section>
      {/* Follows the format of the HA Heart Transplant Registry print-out (no HA branding): black on white, Arial, full grid. */}
      <div className="overflow-x-auto bg-white p-4 text-black" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
        <div className="min-w-[1500px]">
          <div className="mb-4 flex items-start">
            <div className="flex-1 text-[17px]">
              {organModule.label} Transplant Registry - Waiting List :<span className="ml-16">All patients (Active)</span>
            </div>
            <div className="text-[17px]">{reportId}</div>
          </div>
          <table className="w-full border-collapse border-2 border-black text-[14px] leading-snug">
            <thead>
              <tr>
                <RegTh lines={["Name /", "HKID"]} className="min-w-[200px]" />
                <RegTh lines={["Sex", "Age"]} />
                <RegTh lines={["Blood", "Group"]} />
                <RegTh lines={["BH", "(cm)"]} />
                <RegTh lines={["BW", "(kg)"]} />
                <RegTh lines={["BSA", <>(m<sup>2</sup>)</>]} />
                <RegTh lines={["Reg. Date", "On List Date"]} ruleAfter={0} className="min-w-[130px]" />
                <RegTh lines={["Status", "Priority"]} ruleAfter={0} className="min-w-[120px]" />
                <RegTh lines={["HBsAg"]} />
                <RegTh lines={["Anti-", "HCV"]} />
                <RegTh lines={["Anti-", "HIV"]} />
                <RegTh lines={["CMV", "IgG"]} />
                <RegTh lines={["EBV", "IgG"]} />
                <RegTh lines={["Anti-HBs"]} className="min-w-[95px]" />
                <RegTh lines={["Anti-", "HBc"]} />
                <RegTh lines={["HBeAg"]} />
                <RegTh lines={["cPRA"]} className="min-w-[80px]" />
                <RegTh lines={["Donor", "Specific", "Antibody"]} small className="min-w-[95px]" />
                {isHeart ? (
                  <>
                    <RegTh lines={["Last Cath Date"]} className="min-w-[125px]" />
                    <RegTh lines={["PA", "Baseline", "Nipride"]} ruleAfter={1} className="min-w-[125px]" />
                    <RegTh lines={["PVR", "Baseline", "Nipride"]} ruleAfter={1} className="min-w-[95px]" />
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <RegTd colSpan={isHeart ? 21 : 18}>No patients on the active {organModule.label.toLowerCase()} list.</RegTd>
                </tr>
              ) : null}
              {rows.map((recipient) => {
                const haemo = isHeart ? heartHaemodynamics(recipient) : null;
                return (
                  <tr key={recipient.id}>
                    <RegTd align="left">
                      <Link href={`/waitlist/edit?id=${recipient.id}`} className="text-black hover:underline">
                        {registryName(recipient)}
                      </Link>
                      <span className="block">{recipient.hkid}</span>
                    </RegTd>
                    <RegTd>
                      {recipient.sex === "female" ? "F" : "M"}
                      <span className="block">{recipient.age}</span>
                    </RegTd>
                    <RegTd>{bloodLabel(recipient)}</RegTd>
                    <RegTd>{recipient.heightCm}</RegTd>
                    <RegTd>{recipient.weightKg}</RegTd>
                    <RegTd>{bsa(recipient.heightCm, recipient.weightKg).toFixed(2)}</RegTd>
                    <RegTd>
                      {formatDate(recipient.registrationDate)}
                      <span className="block">{formatDate(recipient.onListDate)}</span>
                    </RegTd>
                    <RegTd>
                      {recipient.outcome === "waiting" ? "Active" : "Suspended"}
                      <span className="block">{organModule.urgency(recipient)}</span>
                    </RegTd>
                    {SEROLOGY_TESTS.map((test) => (
                      <RegTd key={test.key}>
                        {serologyShort(recipient.serology[test.key])}
                        {test.key === "antiHbs" && recipient.serology.antiHbs === "pos" && recipient.serology.antiHbsTitre != null ? (
                          <span className="block">{recipient.serology.antiHbsTitre} mIU/mL</span>
                        ) : null}
                      </RegTd>
                    ))}
                    <RegTd>{recipient.cpra}%</RegTd>
                    <RegTd>
                      {serologyShort(recipient.donorSpecificAntibody)}
                      {recipient.donorSpecificAntibody === "pos" && recipient.dsaDetail ? (
                        <span className="block">{recipient.dsaDetail}</span>
                      ) : null}
                    </RegTd>
                    {haemo ? (
                      <>
                        <RegTd>{formatDate(haemo.lastCathDate)}</RegTd>
                        <RegTd>
                          {haemo.paBaseline}
                          <span className="block">{haemo.paNipride}</span>
                        </RegTd>
                        <RegTd>
                          {haemo.pvrBaseline}
                          <span className="block">{haemo.pvrNipride}</span>
                        </RegTd>
                      </>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="mt-2 text-xs text-[#5c6f6d]">
        Click a name to edit. BSA by the Mosteller formula. Dates DD/MM/YYYY. Pos positive, Neg negative, N/D not done or pending.
        {isHeart ? " PA as systolic/diastolic mean, mmHg. PVR in Wood units. A dash means not done." : ""}
      </p>
    </section>
  );
}

// SURNAME, GIVEN NAMES in capitals, as on the registry.
function registryName(recipient: Recipient): string {
  return [recipient.surname, recipient.givenNames].filter(Boolean).join(", ").toUpperCase();
}

// Header cell in the print-out style. `ruleAfter` draws the short rule under that line, as under
// "Reg. Date", "Status", and the "Baseline" lines of PA and PVR.
function RegTh({
  lines,
  ruleAfter,
  small,
  className = "",
}: {
  lines: React.ReactNode[];
  ruleAfter?: number;
  small?: boolean;
  className?: string;
}) {
  return (
    <th className={`border border-black px-1.5 pb-1 pt-1.5 text-center align-top font-normal ${small ? "text-[12px] leading-tight" : ""} ${className}`}>
      {lines.map((line, index) => (
        <span
          key={index}
          className={`mx-auto block w-fit ${index === ruleAfter ? "border-b border-black px-3 pb-1" : ""} ${index > 0 && !small ? "pt-1.5" : ""}`}
        >
          {line}
        </span>
      ))}
    </th>
  );
}

function RegTd({
  children,
  align = "center",
  colSpan,
}: {
  children: React.ReactNode;
  align?: "left" | "center";
  colSpan?: number;
}) {
  return (
    <td colSpan={colSpan} className={`whitespace-nowrap border border-black px-1.5 py-1 align-top ${align === "left" ? "text-left" : "text-center"}`}>
      {children}
    </td>
  );
}

function HistoricalList({
  recipients,
  matches,
  donors,
}: {
  recipients: Recipient[];
  matches: Awaited<ReturnType<typeof listMatches>>;
  donors: Donor[];
}) {
  const rows = recipients
    .filter((item) => isHistorical(item.outcome))
    .sort((a, b) => (b.removedDate ?? "").localeCompare(a.removedDate ?? "") || a.name.localeCompare(b.name));
  const donorById = new Map(donors.map((item) => [item.id, item]));
  const transplants = matches
    .filter((match) => match.decisionStatus === "accepted" && match.offeredRecipientId)
    .map((match) => ({
      match,
      donor: donorById.get(match.donorId),
      recipient: recipients.find((item) => item.id === match.offeredRecipientId),
    }))
    .filter((item): item is { match: typeof item.match; donor: Donor; recipient: Recipient } =>
      Boolean(item.donor && item.recipient && item.recipient.outcome === "transplanted"),
    );

  return (
    <>
      <Panel title="Removed from the active list">
        {rows.length === 0 ? (
          <p className="text-sm text-[#5c6f6d]">No historical patients for this selection.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-[#f4f8f7] text-[#143331]">
                <tr>
                  <Th top="Name /" bottom="HKID" />
                  <Th top="Organ" />
                  <Th top="Sex" bottom="Age" />
                  <Th top="Blood" bottom="Group" />
                  <Th top="Reg. Date" bottom="On List Date" split />
                  <Th top="Date Removed" />
                  <Th top="Time on List" />
                  <Th top="Outcome" />
                  <Th top="Reason" />
                </tr>
              </thead>
              <tbody>
                {rows.map((recipient) => (
                  <tr key={recipient.id} className="align-top">
                    <Td>
                      <Link href={`/waitlist/edit?id=${recipient.id}`} className="font-medium text-[#0c6b66]">
                        {registryName(recipient)}
                      </Link>
                      <span className="block font-mono">{recipient.hkid || "—"}</span>
                    </Td>
                    <Td>{getOrgan(recipient.organ).label}</Td>
                    <Td>
                      {recipient.sex === "female" ? "F" : "M"}
                      <span className="block">{recipient.age}</span>
                    </Td>
                    <Td>{bloodLabel(recipient)}</Td>
                    <Td>
                      {formatDate(recipient.registrationDate)}
                      <span className="block">{formatDate(recipient.onListDate)}</span>
                    </Td>
                    <Td>{formatDate(recipient.removedDate)}</Td>
                    <Td>{recipient.daysWaiting} days</Td>
                    <Td>
                      <StatusPill outcome={recipient.outcome} />
                    </Td>
                    <Td className="min-w-64 !whitespace-normal">{recipient.removalReason || "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel title="Transplant details">
        {transplants.length === 0 ? (
          <p className="text-sm text-[#5c6f6d]">
            No transplants recorded yet. Accepting an offer on a match marks the patient Transplanted, moves them to this
            Historical list, and adds the donor and transplant details here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-[#f4f8f7] text-[#143331]">
                <tr>
                  <Th top="Patient" />
                  <Th top="Organ" />
                  <Th top="Donor Age" />
                  <Th top="Donor Sex" />
                  <Th top="Donor Blood Group" />
                  <Th top="Cold Storage Time" />
                  <Th top="Tissue Match" />
                  <Th top="Graft Outcome" />
                  <Th top="Patient Outcome" />
                </tr>
              </thead>
              <tbody>
                {transplants.map(({ match, donor, recipient }) => (
                  <tr key={match.id}>
                    <Td>
                      <Link href={`/matches/view?id=${match.id}`} className="font-medium text-[#0c6b66]">
                        {recipient.name}
                      </Link>
                    </Td>
                    <Td>{getOrgan(recipient.organ).label}</Td>
                    <Td>{donor.age}</Td>
                    <Td className="capitalize">{donor.sex}</Td>
                    <Td>{bloodLabel(donor)}</Td>
                    <Td>{donor.coldIschaemicHours} h</Td>
                    <Td>{hlaMismatch(donor, recipient)}</Td>
                    <Td className="text-[#5c6f6d]">Follow-up pending</Td>
                    <Td className="text-[#5c6f6d]">Follow-up pending</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

function reportReference(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `WL${get("year")}${get("month")}${get("day")}-${get("hour")}${get("minute")}${get("second")}`;
}

function hlaMismatch(donor: Donor, recipient: Recipient): string {
  if (!donor.hlaComplete || !recipient.hlaComplete || donor.hlaAntigens.length === 0) return "HLA incomplete";
  const own = new Set(recipient.hlaAntigens.map((item) => item.toUpperCase()));
  const mismatched = donor.hlaAntigens.filter((item) => !own.has(item.toUpperCase())).length;
  return `${mismatched}/${donor.hlaAntigens.length} HLA mismatched`;
}

function StatusPill({ outcome }: { outcome: OutcomeStatus }) {
  const tone: Record<OutcomeStatus, string> = {
    waiting: "bg-[#e3f1ef] text-[#0c6b66]",
    suspended: "bg-amber-50 text-amber-900",
    transplanted: "bg-[#e6edf8] text-[#1a3a6b]",
    removed_deteriorated: "bg-[#f1f1f1] text-[#5c6f6d]",
    removed_improved: "bg-[#f1f1f1] text-[#5c6f6d]",
    died_waiting: "bg-red-50 text-red-800",
  };
  const label = outcome === "waiting" ? "Active" : outcome === "suspended" ? "Suspended" : outcomeLabel(outcome);
  return <span className={`inline-block rounded px-1.5 py-0.5 font-medium ${tone[outcome]}`}>{label}</span>;
}

// Two-line heading as on the HA print-out. "split" draws the rule between the two values.
function Th({ top, bottom, split }: { top: React.ReactNode; bottom?: React.ReactNode; split?: boolean }) {
  return (
    <th className="whitespace-nowrap border border-[#d5e0de] px-2 py-1.5 text-center align-bottom font-medium">
      <span className={`block ${split ? "border-b border-[#143331] pb-0.5" : ""}`}>{top}</span>
      {bottom ? <span className="block pt-0.5">{bottom}</span> : null}
    </th>
  );
}

function Td({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <td className={`whitespace-nowrap border border-[#d5e0de] px-2 py-1.5 ${className}`}>{children}</td>;
}

function Filter({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link href={href} className={`rounded px-3 py-1 ${active ? "bg-[#0c6b66] text-white" : "bg-white text-[#143331]"}`}>
      {label}
    </Link>
  );
}

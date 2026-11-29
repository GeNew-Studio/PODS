"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { Choice, Field, NumberInput, SavedNote, TextArea, TextInput } from "@/components/ClinicalFields";
import { CountChart, MaterialsChart } from "@/components/CountChart";
import { OrganReportSummary } from "@/components/OrganReportSummary";
import { Missing, PageIntro, Panel } from "@/components/ui";
import {
  MATERIAL_CATEGORIES,
  STAFF_TEAMS,
  blankOperativeReport,
  countState,
  countSummary,
  operativeGaps,
  type CountRow,
  type MaterialRow,
  type OperativeReport,
  type StaffMember,
  type StaffTeam,
} from "@/lib/clinical";
import { useData } from "@/lib/client";
import { IMPLANT_HOSPITAL, bloodLabel } from "@/lib/constants";
import { findTransportForMatch, getMatch, getOperativeReport, getRecipient, saveOperativeReport } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { getOrgan } from "@/lib/organs/registry";
import type { Recipient } from "@/lib/types";

// Operation note in the order taught for surgical operation notes: the admin, the surgery and
// the reason, the findings, the procedure (with the swab, needle, and instrument count), the
// post-operative plan, discharge and follow-up, and the sign-off.

export default function OperativeReportPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading operative report…</p>}>
      <Loader />
    </Suspense>
  );
}

function Loader() {
  const matchId = useSearchParams().get("match") ?? "";
  const data = useData(`operation:${matchId}`, async () => {
    const match = await getMatch(matchId);
    if (!match) return null;
    const [report, job, recipient] = await Promise.all([
      getOperativeReport(matchId),
      findTransportForMatch(matchId),
      match.offeredRecipientId ? getRecipient(match.offeredRecipientId) : Promise.resolve(null),
    ]);
    return { match, report, job, recipient };
  });
  if (data === undefined) return <p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading operative report…</p>;
  if (!data) return <Missing what="match" />;
  const { match, report, job, recipient } = data;
  if (match.decisionStatus !== "accepted" || !match.offeredRecipientId) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-6 text-sm">
        <p>The operative report opens once an offer has been accepted.</p>
        <Link href={`/matches/view?id=${match.id}`} className="font-medium text-[#0c6b66] underline">
          Back to the match
        </Link>
      </main>
    );
  }
  const row = match.eligible.find((item) => item.recipientId === match.offeredRecipientId);
  const initial =
    report ??
    blankOperativeReport({
      matchId: match.id,
      donorId: match.donorId,
      donorName: match.donorName,
      recipientId: match.offeredRecipientId,
      recipientName: row?.recipientName ?? "Recipient",
      organ: match.organ,
      hospital: job?.destinationName ?? IMPLANT_HOSPITAL,
    });
  return <ReportForm key={match.id} initial={initial} recipient={recipient} delivered={job?.status === "delivered"} hasJob={Boolean(job)} />;
}

const cell = "w-full rounded border border-[#d5e0de] bg-white px-1.5 py-1 text-sm disabled:bg-transparent disabled:border-transparent";

function numberOrNull(raw: string): number | null {
  if (raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : null;
}

function Section({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return <Panel title={`${number} · ${title}`}>{children}</Panel>;
}

function ReportForm({
  initial,
  recipient,
  delivered,
  hasJob,
}: {
  initial: OperativeReport;
  recipient: Recipient | null;
  delivered: boolean;
  hasJob: boolean;
}) {
  const [report, setReport] = useState<OperativeReport>(initial);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const organ = getOrgan(report.organ);
  const locked = report.status === "completed";
  const set = <K extends keyof OperativeReport>(key: K, value: OperativeReport[K]) => setReport((current) => ({ ...current, [key]: value }));
  const text = (key: keyof OperativeReport) => ({
    value: String(report[key] ?? ""),
    onChange: (value: string) => set(key, value as never),
    disabled: locked,
  });
  const persist = async (next: OperativeReport) => {
    setReport(next);
    await saveOperativeReport(next);
    setSavedAt(new Date().toISOString());
  };
  const setCount = (key: string, patch: Partial<CountRow>) =>
    set(
      "counts",
      report.counts.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  const setMaterial = (id: string, patch: Partial<MaterialRow>) =>
    set(
      "materials",
      report.materials.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  const setStaff = (id: string, patch: Partial<StaffMember>) =>
    set(
      "staff",
      report.staff.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  const gaps = operativeGaps(report);
  const summary = countSummary(report.counts);
  const durationMin =
    report.startAt && report.endAt ? Math.round((new Date(report.endAt).getTime() - new Date(report.startAt).getTime()) / 60000) : null;

  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <Link href="/theatre" className="text-sm text-[#0c6b66]">
        ← Theatre
      </Link>
      <PageIntro
        eyebrow={`Operation note · ${organ.label} implant`}
        title={report.recipientName}
        text={`${report.procedure} at ${report.hospital}. Donor ${report.donorName}. Written by the operating surgeon in the standard order: the admin, the surgery and the reason, the findings, the procedure, the post-operative plan, and the sign-off.`}
        action={
          <div className="flex items-center gap-3">
            <SavedNote at={savedAt} />
            {locked ? (
              <button type="button" onClick={() => persist({ ...report, status: "draft", completedAt: null })} className="rounded border border-[#0c6b66] px-3 py-2 text-sm text-[#0c6b66]">
                Reopen note
              </button>
            ) : (
              <button type="button" onClick={() => persist(report)} className="rounded bg-[#0c6b66] px-4 py-2 text-sm font-medium text-white">
                Save draft
              </button>
            )}
          </div>
        }
      />
      {!delivered ? (
        <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {hasJob ? "The organ is still in transit." : "No transport has been dispatched for this organ yet."} The note can be prepared now and signed after the
          operation.
        </p>
      ) : null}
      {locked ? (
        <p className="rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Surgery finished. Note signed by {report.surgeon}
          {report.surgeonGrade ? `, ${report.surgeonGrade}` : ""}, {formatWhen(report.completedAt!)}.{" "}
          <Link href={`/theatre/notes?match=${report.matchId}`} className="font-medium underline">
            Go to post-operative progress notes
          </Link>
        </p>
      ) : null}

      <OrganReportSummary donorId={report.donorId} />

      <Section number={1} title="The admin">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Patient">
            <p className="mt-1 text-sm">
              {report.recipientName}
              {recipient ? ` · HKID ${recipient.hkid || "not recorded"} · ${recipient.age} y · ${recipient.sex} · ${bloodLabel(recipient)}` : ""}
            </p>
          </Field>
          <Field label="Hospital">
            <p className="mt-1 text-sm">{report.hospital}</p>
          </Field>
          <Field label="Knife to skin (date and time)">
            <TextInput type="datetime-local" {...text("startAt")} />
          </Field>
          <Field label="Skin closed" hint={durationMin !== null && durationMin > 0 ? `Duration ${Math.floor(durationMin / 60)} h ${durationMin % 60} min` : undefined}>
            <TextInput type="datetime-local" {...text("endAt")} />
          </Field>
          <Field label="Consultant overseeing care" wide>
            <TextInput {...text("consultant")} placeholder="Name and specialty" />
          </Field>
        </div>
        <p className="mt-4 mb-1 text-sm font-medium text-[#143331]">Members of staff in theatre</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-[#5c6f6d]">
              <tr>
                <th className="w-48 py-1.5 pr-2 font-medium">Team</th>
                <th className="py-1.5 pr-2 font-medium">Name</th>
                <th className="py-1.5 pr-2 font-medium">Designation</th>
                <th className="w-16 py-1.5" />
              </tr>
            </thead>
            <tbody>
              {STAFF_TEAMS.flatMap((team) => report.staff.filter((member) => member.team === team)).map((member) => (
                <tr key={member.id} className="border-t border-[#d5e0de]">
                  <td className="py-1.5 pr-2">
                    <select value={member.team} disabled={locked} onChange={(event) => setStaff(member.id, { team: event.target.value as StaffTeam })} className={cell}>
                      {STAFF_TEAMS.map((team) => (
                        <option key={team}>{team}</option>
                      ))}
                    </select>
                  </td>
                  <td className="py-1.5 pr-2">
                    <input value={member.name} disabled={locked} onChange={(event) => setStaff(member.id, { name: event.target.value })} className={cell} placeholder="Name" />
                  </td>
                  <td className="py-1.5 pr-2">
                    <input value={member.designation} disabled={locked} onChange={(event) => setStaff(member.id, { designation: event.target.value })} className={cell} />
                  </td>
                  <td className="py-1.5 text-right">
                    {!locked ? (
                      <button type="button" onClick={() => set("staff", report.staff.filter((item) => item.id !== member.id))} className="text-xs text-red-700 underline">
                        Remove
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!locked ? (
          <button
            type="button"
            onClick={() => set("staff", [...report.staff, { id: crypto.randomUUID(), team: "Surgical", name: "", designation: "" }])}
            className="mt-2 rounded border border-[#d5e0de] bg-white px-3 py-1.5 text-sm"
          >
            Add staff member
          </button>
        ) : null}
      </Section>

      <Section number={2} title="The surgery and the reason">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full title of the operation" hint="No abbreviations" wide>
            <TextInput {...text("procedure")} />
          </Field>
          <Field label="Additional procedures undertaken" hint="Major to minor" wide>
            <TextInput {...text("additionalProcedures")} placeholder="e.g. Back-table reconstruction of accessory right hepatic artery" />
          </Field>
          <Field label="Urgency">
            <Choice value={report.urgency} options={["Emergency", "Elective"]} onChange={(value) => set("urgency", value as OperativeReport["urgency"])} blank={null} disabled={locked} />
          </Field>
          <Field label="Type of anaesthetic">
            <TextInput {...text("anaesthetic")} placeholder="e.g. General anaesthesia, arterial and central lines" />
          </Field>
          <Field label="Indication (pre-operative diagnosis)" wide>
            <TextArea {...text("indication")} rows={2} placeholder={`e.g. End-stage ${report.organ === "liver" ? "liver disease" : report.organ === "heart" ? "heart failure" : "lung disease"} due to …, on the waiting list since …`} />
          </Field>
        </div>
      </Section>

      <Section number={3} title="The findings">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Findings" hint="Site, size, colour, and volume of structures involved. Relevant negatives." wide>
            <TextArea {...text("findings")} rows={4} placeholder="Recipient anatomy, native organ, adhesions, graft appearance after reperfusion, haemostasis." />
          </Field>
          <Field label="Post-operative diagnosis" wide>
            <TextInput {...text("postOpDiagnosis")} />
          </Field>
          <Field label="Any difficulties" wide>
            <TextInput {...text("difficulties")} placeholder="None, or what and how it was managed" />
          </Field>
          <Field label="Blood loss">
            <Choice
              value={report.bloodLossType}
              options={[
                { value: "Estimated", label: "Estimated blood loss (EBL)" },
                { value: "Measured", label: "Measured blood loss (MBL)" },
              ]}
              onChange={(value) => set("bloodLossType", value as OperativeReport["bloodLossType"])}
              blank={null}
              disabled={locked}
            />
          </Field>
          <Field label={`${report.bloodLossType === "Measured" ? "MBL" : "EBL"} (mL)`}>
            <NumberInput value={report.bloodLossMl} onChange={(value) => set("bloodLossMl", value)} disabled={locked} />
          </Field>
          <Field label="Transfusion" wide>
            <TextInput {...text("transfusion")} placeholder="e.g. 4 RBC, 4 FFP, 1 pool platelets, cell salvage 800 mL" />
          </Field>
        </div>
      </Section>

      <Section number={4} title="The procedure">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Position">
            <TextInput {...text("position")} />
          </Field>
          <Field label="Prepped and draped">
            <TextInput {...text("prep")} placeholder="e.g. Chlorhexidine in alcohol, chest to knees" />
          </Field>
          <Field label="Incision (and instrument)">
            <TextInput {...text("incision")} placeholder="e.g. Median sternotomy with oscillating saw" />
          </Field>
          <Field label="Antibiotic prophylaxis">
            <TextInput {...text("antibioticProphylaxis")} placeholder="Drug, dose, time given" />
          </Field>
          <Field label="Energy modality">
            <TextInput {...text("energyModality")} placeholder="e.g. Monopolar diathermy, argon beam" />
          </Field>
          <Field label="Implant warm ischaemic time (min)" hint="Out of ice to reperfusion">
            <NumberInput value={report.implantWarmMinutes} onChange={(value) => set("implantWarmMinutes", value)} disabled={locked} />
          </Field>
          <Field label="Step-by-step description" hint="Justify any unusual step" wide>
            <TextArea {...text("steps")} rows={6} placeholder="Explant of native organ, back-table preparation, implantation sequence, reperfusion, haemostasis." />
          </Field>
        </div>

        <p className="mt-4 mb-1 text-sm font-medium text-[#143331]">Anastomoses, sutures, and type of suturing</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-[#5c6f6d]">
              <tr>
                <th className="py-1.5 pr-2 font-medium">Anastomosis</th>
                <th className="py-1.5 pr-2 font-medium">Technique</th>
                <th className="py-1.5 font-medium">Suture</th>
              </tr>
            </thead>
            <tbody>
              {report.anastomoses.map((row, index) => (
                <tr key={row.name} className="border-t border-[#d5e0de]">
                  <td className="py-1.5 pr-2 font-medium">{row.name}</td>
                  {(["technique", "suture"] as const).map((key) => (
                    <td key={key} className="py-1.5 pr-2">
                      <input
                        value={row[key]}
                        disabled={locked}
                        onChange={(event) =>
                          set(
                            "anastomoses",
                            report.anastomoses.map((item, i) => (i === index ? { ...item, [key]: event.target.value } : item)),
                          )
                        }
                        className={cell}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Complications">
            <TextInput {...text("complications")} />
          </Field>
          <Field label="Wound closure technique">
            <TextInput {...text("closure")} placeholder="Layers and suture" />
          </Field>
          <Field label="Packs or drains used" hint="Type, size, site, and what is draining at the end">
            <TextInput {...text("drains")} />
          </Field>
          <Field label="Samples obtained" hint="What, and how they were taken">
            <TextInput {...text("samples")} placeholder="e.g. Graft biopsy at reperfusion, native organ to histology" />
          </Field>
        </div>
      </Section>

      <Panel title={`Swab, needle, and instrument count · ${summary.correct} correct, ${summary.discrepancy} discrepancy, ${summary.pending} pending`}>
        <p className="mb-3 text-xs text-[#5c6f6d]">
          Counted aloud by the scrub and circulating nurse: a baseline before incision, items added during the case, a closing count before the cavity is
          closed, and a final count at skin closure. Each must equal baseline plus added.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-[#5c6f6d]">
              <tr>
                <th className="py-1.5 pr-2 font-medium">Item</th>
                <th className="w-20 py-1.5 pr-2 font-medium">Baseline</th>
                <th className="w-20 py-1.5 pr-2 font-medium">Added</th>
                <th className="w-20 py-1.5 pr-2 font-medium">Expected</th>
                <th className="w-20 py-1.5 pr-2 font-medium">Closing</th>
                <th className="w-20 py-1.5 pr-2 font-medium">Final</th>
                <th className="py-1.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {report.counts.map((row) => {
                const state = countState(row);
                return (
                  <tr key={row.key} className={`border-t border-[#d5e0de] ${state === "discrepancy" ? "bg-red-50" : ""}`}>
                    <td className="py-1.5 pr-2">
                      {row.key.startsWith("custom:") && !locked ? (
                        <input value={row.item} onChange={(event) => setCount(row.key, { item: event.target.value })} className={cell} />
                      ) : (
                        row.item
                      )}
                    </td>
                    {(["initial", "added"] as const).map((key) => (
                      <td key={key} className="py-1.5 pr-2">
                        <input
                          type="number"
                          min={0}
                          value={row[key]}
                          disabled={locked}
                          onChange={(event) => setCount(row.key, { [key]: numberOrNull(event.target.value) ?? 0 })}
                          className={cell}
                        />
                      </td>
                    ))}
                    <td className="py-1.5 pr-2 font-medium">{row.initial + row.added}</td>
                    {(["closing", "final"] as const).map((key) => (
                      <td key={key} className="py-1.5 pr-2">
                        <input
                          type="number"
                          min={0}
                          value={row[key] ?? ""}
                          disabled={locked}
                          onChange={(event) => setCount(row.key, { [key]: numberOrNull(event.target.value) })}
                          className={cell}
                        />
                      </td>
                    ))}
                    <td className="py-1.5 text-xs font-medium">
                      {state === "correct" ? (
                        <span className="text-emerald-800">✓ Correct</span>
                      ) : state === "discrepancy" ? (
                        <span className="text-red-800">! Discrepancy</span>
                      ) : (
                        <span className="text-[#5c6f6d]">… Pending</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!locked ? (
          <button
            type="button"
            onClick={() => set("counts", [...report.counts, { key: `custom:${crypto.randomUUID()}`, item: "Other item", initial: 0, added: 0, closing: null, final: null }])}
            className="mt-2 rounded border border-[#d5e0de] bg-white px-3 py-1.5 text-sm"
          >
            Add count item
          </button>
        ) : null}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Scrub nurse (count signed)">
            <TextInput {...text("countScrubSigned")} />
          </Field>
          <Field label="Circulating nurse (count signed)">
            <TextInput {...text("countCircSigned")} />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={report.surgeonInformed} disabled={locked} onChange={(event) => set("surgeonInformed", event.target.checked)} />
            Surgeon told the result of the final count
          </label>
          {summary.discrepancy ? (
            <Field label="Action taken for the discrepancy" wide>
              <TextArea {...text("discrepancyAction")} placeholder="Surgeon informed, field and floor searched, intraoperative X-ray result, incident report number." />
            </Field>
          ) : null}
        </div>
      </Panel>

      <Panel title="Materials used">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-[#5c6f6d]">
              <tr>
                <th className="w-44 py-1.5 pr-2 font-medium">Category</th>
                <th className="py-1.5 pr-2 font-medium">Item</th>
                <th className="w-28 py-1.5 pr-2 font-medium">Size or unit</th>
                <th className="w-20 py-1.5 pr-2 font-medium">Qty</th>
                <th className="w-32 py-1.5 pr-2 font-medium">Lot no.</th>
                <th className="w-16 py-1.5" />
              </tr>
            </thead>
            <tbody>
              {report.materials.map((row) => (
                <tr key={row.id} className="border-t border-[#d5e0de]">
                  <td className="py-1.5 pr-2">
                    <select value={row.category} disabled={locked} onChange={(event) => setMaterial(row.id, { category: event.target.value })} className={cell}>
                      {MATERIAL_CATEGORIES.map((category) => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>
                  </td>
                  {(["item", "spec"] as const).map((key) => (
                    <td key={key} className="py-1.5 pr-2">
                      <input value={row[key]} disabled={locked} onChange={(event) => setMaterial(row.id, { [key]: event.target.value })} className={cell} />
                    </td>
                  ))}
                  <td className="py-1.5 pr-2">
                    <input
                      type="number"
                      min={0}
                      value={row.qty}
                      disabled={locked}
                      onChange={(event) => setMaterial(row.id, { qty: numberOrNull(event.target.value) ?? 0 })}
                      className={cell}
                    />
                  </td>
                  <td className="py-1.5 pr-2">
                    <input value={row.lot} disabled={locked} onChange={(event) => setMaterial(row.id, { lot: event.target.value })} className={cell} placeholder="For traceability" />
                  </td>
                  <td className="py-1.5 text-right">
                    {!locked ? (
                      <button type="button" onClick={() => set("materials", report.materials.filter((item) => item.id !== row.id))} className="text-xs text-red-700 underline">
                        Remove
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!locked ? (
          <button
            type="button"
            onClick={() => set("materials", [...report.materials, { id: crypto.randomUUID(), category: "Other", item: "", spec: "", qty: 1, lot: "" }])}
            className="mt-2 rounded border border-[#d5e0de] bg-white px-3 py-1.5 text-sm"
          >
            Add material
          </button>
        ) : null}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Count chart">
          <CountChart rows={report.counts} />
        </Panel>
        <Panel title="Materials chart">
          <MaterialsChart rows={report.materials} />
        </Panel>
      </div>

      <Section number={5} title="Post-operative plan">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Specimens removed">
            <TextInput {...text("specimens")} placeholder="e.g. Explanted native liver" />
          </Field>
          <Field label="Pathology analysis requested">
            <Choice
              value={report.pathologyUrgency}
              options={["Urgent", "Routine", "Not applicable"]}
              onChange={(value) => set("pathologyUrgency", value as OperativeReport["pathologyUrgency"])}
              blank={null}
              disabled={locked}
            />
          </Field>
          <Field label="Level of care and monitoring">
            <TextInput {...text("monitoring")} placeholder="e.g. Post-op ITC, invasive monitoring, hourly observations" />
          </Field>
          <Field label="DVT prophylaxis">
            <TextInput {...text("dvtProphylaxis")} placeholder="e.g. Stockings and IPC now, LMWH from POD 1 if platelets above 50" />
          </Field>
          <Field label="Analgesia">
            <TextInput {...text("analgesia")} />
          </Field>
          <Field label="Antibiotics">
            <TextInput {...text("postOpAntibiotics")} />
          </Field>
          <Field label="Nutrition, fluids, eating and drinking">
            <TextInput {...text("nutrition")} />
          </Field>
          <Field label="ERAS (enhanced recovery) care">
            <TextInput {...text("eras")} placeholder="e.g. Early extubation, sit out POD 1, early enteral feeding" />
          </Field>
          <Field label="Timing for pack, drain, and catheter removal" wide>
            <TextInput {...text("removalTiming")} placeholder="e.g. Drains when under 100 mL/24 h, urinary catheter POD 3" />
          </Field>
          <Field label="Specialist input needed" wide>
            <TextInput {...text("specialistInput")} placeholder="e.g. Transplant physician, physiotherapy, dietitian, transplant coordinator" />
          </Field>
        </div>
      </Section>

      <Section number={6} title="Discharge and follow-up">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Estimated date of discharge">
            <input
              type="date"
              value={report.estimatedDischarge}
              disabled={locked}
              onChange={(event) => set("estimatedDischarge", event.target.value)}
              className="mt-1 w-full rounded border border-[#d5e0de] bg-white px-2 py-1.5 text-sm disabled:bg-[#f3f6f5]"
            />
          </Field>
          <Field label="Follow-up plan" wide>
            <TextArea {...text("followUp")} rows={2} placeholder="e.g. Transplant clinic weekly for 3 months, tacrolimus levels, biopsy schedule" />
          </Field>
        </div>
      </Section>

      <Section number={7} title="The sign-off">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Operating surgeon (print name)">
            <TextInput {...text("surgeon")} />
          </Field>
          <Field label="Grade">
            <TextInput {...text("surgeonGrade")} placeholder="e.g. Consultant" />
          </Field>
          <Field label="Contact (pager or extension)">
            <TextInput {...text("contact")} />
          </Field>
        </div>
        {!locked ? (
          <div className="mt-4">
            {gaps.length ? (
              <ul className="mb-3 list-disc space-y-1 pl-5 text-sm text-amber-900">
                {gaps.map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
            ) : (
              <p className="mb-3 text-sm text-emerald-800">Counts reconcile and the note is ready to sign.</p>
            )}
            <button
              type="button"
              disabled={gaps.length > 0}
              onClick={() => persist({ ...report, status: "completed", completedAt: new Date().toISOString() })}
              className="rounded bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Sign note and finish surgery
            </button>
            <p className="mt-2 text-xs text-[#5c6f6d]">Signing opens the post-operative progress notes for the medical team.</p>
          </div>
        ) : null}
      </Section>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { Choice, Field, TextArea, TextInput } from "@/components/ClinicalFields";
import { Missing, PageIntro, Panel } from "@/components/ui";
import {
  CONSCIOUSNESS_OPTIONS,
  GRAFT_FIELDS,
  LAB_FIELDS,
  NOTE_STATUS_LABELS,
  OUTPUT_FIELDS,
  PAIN_OPTIONS,
  SHIFT_OPTIONS,
  SIL_OPTIONS,
  VITAL_FIELDS,
  VOMITING_OPTIONS,
  blankIvRow,
  blankProgressNote,
  postOpDay,
  type IvFluidRow,
  type NoteStatus,
  type OperativeReport,
  type ProgressNote,
  type TextField,
} from "@/lib/clinical";
import { useData } from "@/lib/client";
import { getOperativeReport, listProgressNotes, saveProgressNote } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { getOrgan } from "@/lib/organs/registry";

// Post-operative progress note laid out like the ward form: date, time, and post-op day;
// observations, general signs, fluid balance, and outputs; progress, pain, and vomiting;
// systems; investigations; IV fluids for the next 24 hours and orders; SIL/VSIL status,
// where the patient goes, discharge, and signature. Then the attending's review.

export default function ProgressNotesPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading progress notes…</p>}>
      <Loader />
    </Suspense>
  );
}

function Loader() {
  const matchId = useSearchParams().get("match") ?? "";
  const data = useData(`notes:${matchId}`, async () => {
    const report = await getOperativeReport(matchId);
    return { report, notes: report ? await listProgressNotes(matchId) : [] };
  });
  if (!data) return <p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading progress notes…</p>;
  const { report, notes } = data;
  if (!report) return <Missing what="operative report" />;
  if (report.status !== "completed") {
    return (
      <main className="mx-auto max-w-6xl px-4 py-6 text-sm">
        <p>Progress notes open once the operation note is signed and surgery is finished.</p>
        <Link href={`/theatre/view?match=${matchId}`} className="font-medium text-[#0c6b66] underline">
          Go to the operation note
        </Link>
      </main>
    );
  }
  return <Notes report={report} notes={notes} />;
}

const ROLES = ["Medical officer (internal medicine)", "Resident (internal medicine)", "Transplant physician", "Associate consultant"];

function Notes({ report, notes }: { report: OperativeReport; notes: ProgressNote[] }) {
  const [draft, setDraft] = useState<ProgressNote | null>(null);
  const organ = getOrgan(report.organ);
  const awaiting = notes.filter((note) => note.status === "awaiting_review").length;
  const day = postOpDay(report);
  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <Link href={`/theatre/view?match=${report.matchId}`} className="text-sm text-[#0c6b66]">
        ← Operation note
      </Link>
      <PageIntro
        eyebrow={`Post-operative progress notes · ${organ.label} transplant`}
        title={report.recipientName}
        text={`${report.procedure}, ${report.hospital}. Surgery finished ${report.completedAt ? formatWhen(report.completedAt) : ""}. Written daily by the medical team on the ward progress form. The attending reviews each note and co-signs it or returns it with comments.`}
        action={
          !draft ? (
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...blankProgressNote({ matchId: report.matchId, recipientId: report.recipientId, recipientName: report.recipientName, organ: report.organ, postOpDay: day }),
                  authorRole: ROLES[0],
                })
              }
              className="rounded bg-[#0c6b66] px-4 py-2 text-sm font-medium text-white"
            >
              New progress note
            </button>
          ) : null
        }
      />
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="rounded bg-white px-2 py-0.5">Post-op day {day}</span>
        <span className="rounded bg-white px-2 py-0.5">
          {notes.length} {notes.length === 1 ? "note" : "notes"}
        </span>
        {awaiting ? <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-950">{awaiting} awaiting attending review</span> : null}
      </div>

      {draft ? (
        <NoteEditor
          note={draft}
          onCancel={() => setDraft(null)}
          onSave={async (note) => {
            await saveProgressNote(note);
            setDraft(null);
          }}
        />
      ) : null}

      {notes.length === 0 && !draft ? (
        <Panel>
          <p className="text-sm text-[#5c6f6d]">No progress notes yet. Write the first one for post-op day {day}.</p>
        </Panel>
      ) : null}
      {notes.map((note) => (
        <NoteCard key={note.id} note={note} />
      ))}
    </main>
  );
}

// ---------- Form layout ----------

// One box of the ward form.
function Box({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`border-[#c9d6d4] p-3 ${className}`}>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#143331]">{title}</p>
      {children}
    </div>
  );
}

function Radio({ name, value, options, onChange }: { name: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return (
    <div className="space-y-0.5 text-sm">
      {options.map((option) => (
        <label key={option} className="flex items-center gap-2">
          <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
          {option}
        </label>
      ))}
    </div>
  );
}

function InlineFields({ fields, values, onChange }: { fields: TextField[]; values: Record<string, string>; onChange: (key: string, value: string) => void }) {
  return (
    <div className="space-y-1">
      {fields.map((field) => (
        <label key={field.key} className="grid grid-cols-[4.5rem_1fr] items-center gap-2 text-sm">
          <span className="font-medium">{field.label}</span>
          <input
            value={values[field.key] ?? ""}
            placeholder={field.placeholder}
            onChange={(event) => onChange(field.key, event.target.value)}
            className="w-full rounded border border-[#d5e0de] bg-white px-1.5 py-0.5"
          />
        </label>
      ))}
    </div>
  );
}

function FieldGrid({ fields, values, onChange }: { fields: TextField[]; values: Record<string, string>; onChange: (key: string, value: string) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {fields.map((field) => (
        <Field key={field.key} label={field.label}>
          <TextInput value={values[field.key] ?? ""} placeholder={field.placeholder} onChange={(value) => onChange(field.key, value)} />
        </Field>
      ))}
    </div>
  );
}

const ivCell = "w-full rounded border border-[#d5e0de] bg-white px-1.5 py-0.5 text-sm";

function NoteEditor({ note: initial, onSave, onCancel }: { note: ProgressNote; onSave: (note: ProgressNote) => Promise<void>; onCancel: () => void }) {
  const [note, setNote] = useState(initial);
  const set = <K extends keyof ProgressNote>(key: K, value: ProgressNote[K]) => setNote((current) => ({ ...current, [key]: value }));
  const setIv = (id: string, patch: Partial<IvFluidRow>) => set("ivFluids", note.ivFluids.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const ready = note.author.trim() && note.progress.trim() && note.orders.trim();
  const written = new Date(note.writtenAt);
  const area = (key: "progress" | "chest" | "abdomen" | "cvs" | "cns" | "investigations" | "orders", rows = 3, placeholder?: string) => (
    <TextArea value={note[key]} onChange={(value) => set(key, value)} rows={rows} placeholder={placeholder} />
  );
  const line = (key: "stools" | "wound" | "discharge" | "sickLeave" | "generalOther", placeholder?: string) => (
    <TextInput value={note[key]} onChange={(value) => set(key, value)} placeholder={placeholder} />
  );

  return (
    <section className="rounded-md border border-[#0c6b66] bg-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d5e0de] px-4 py-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-[#0c6b66]">{initial.attendingComment ? "Amend" : "New"} progress note</h2>
        {initial.attendingComment ? (
          <p className="text-sm text-amber-900">
            {initial.attending} commented: {initial.attendingComment}
          </p>
        ) : null}
      </header>

      <div className="grid border-b border-[#c9d6d4] sm:grid-cols-3">
        <Box title="Date" className="sm:border-r">
          <p className="text-sm">{written.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</p>
        </Box>
        <Box title="Time" className="sm:border-r">
          <p className="text-sm">{written.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
        </Box>
        <Box title="Post-op day">
          <input
            type="number"
            min={0}
            value={note.postOpDay}
            onChange={(event) => set("postOpDay", Math.max(0, Math.round(Number(event.target.value) || 0)))}
            className="w-20 rounded border border-[#d5e0de] px-1.5 py-0.5 text-sm"
          />
        </Box>
      </div>

      <div className="grid border-b border-[#c9d6d4] md:grid-cols-[1.1fr_1fr_1fr_1.1fr]">
        <Box title="Observations" className="md:border-r">
          <InlineFields fields={VITAL_FIELDS} values={note.vitals} onChange={(key, value) => set("vitals", { ...note.vitals, [key]: value })} />
        </Box>
        <Box title="General" className="md:border-r">
          <div className="space-y-0.5 text-sm">
            {(["pallor", "cyanosis", "jaundice"] as const).map((key) => (
              <label key={key} className="flex items-center gap-2 capitalize">
                <input type="checkbox" checked={note[key]} onChange={(event) => set(key, event.target.checked)} />
                {key}
              </label>
            ))}
          </div>
          <div className="mt-2">
            <Radio name={`conscious-${note.id}`} value={note.consciousness} options={CONSCIOUSNESS_OPTIONS} onChange={(value) => set("consciousness", value)} />
          </div>
          <div className="mt-2">{line("generalOther", "Other")}</div>
        </Box>
        <Box title="Fluid balance" className="md:border-r">
          <InlineFields
            fields={[
              { key: "intakeMl", label: "Intake", placeholder: "mL" },
              { key: "outputMl", label: "Output", placeholder: "mL" },
            ]}
            values={{ intakeMl: note.intakeMl, outputMl: note.outputMl }}
            onChange={(key, value) => set(key as "intakeMl" | "outputMl", value)}
          />
        </Box>
        <Box title="Outputs">
          <InlineFields fields={OUTPUT_FIELDS} values={note.outputs} onChange={(key, value) => set("outputs", { ...note.outputs, [key]: value })} />
        </Box>
      </div>

      <div className="grid border-b border-[#c9d6d4] md:grid-cols-[3fr_1fr]">
        <Box title="Progress" className="md:border-r">
          {area("progress", 5, "Overnight events, how the patient is, and the overall impression.")}
        </Box>
        <div>
          <Box title="Pain control" className="border-b">
            <Radio name={`pain-${note.id}`} value={note.painControl} options={PAIN_OPTIONS} onChange={(value) => set("painControl", value)} />
          </Box>
          <Box title="Vomiting">
            <Radio name={`vomit-${note.id}`} value={note.vomiting} options={VOMITING_OPTIONS} onChange={(value) => set("vomiting", value)} />
          </Box>
        </div>
      </div>

      <div className="grid border-b border-[#c9d6d4] md:grid-cols-[3fr_1fr]">
        <div className="md:border-r md:border-[#c9d6d4]">
          <Box title="Chest" className="border-b">
            {area("chest", 2)}
          </Box>
          <Box title="Abdomen" className="border-b">
            {area("abdomen", 2)}
          </Box>
          <div className="grid sm:grid-cols-2">
            <Box title="CVS" className="sm:border-r">
              {area("cvs", 2)}
            </Box>
            <Box title="CNS">{area("cns", 2)}</Box>
          </div>
        </div>
        <div>
          <Box title="Stools" className="border-b">
            {line("stools")}
          </Box>
          <Box title="Wound" className="border-b">
            {line("wound")}
          </Box>
          <Box title="Inv results">{area("investigations", 6, "Imaging, cultures, other results")}</Box>
        </div>
      </div>

      <div className="space-y-3 border-b border-[#c9d6d4] bg-[#f8faf9] p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#0c6b66]">Transplant: graft function, bloods, immunosuppression</p>
        <FieldGrid fields={GRAFT_FIELDS[note.organ]} values={note.graft} onChange={(key, value) => set("graft", { ...note.graft, [key]: value })} />
        <FieldGrid fields={LAB_FIELDS} values={note.labs} onChange={(key, value) => set("labs", { ...note.labs, [key]: value })} />
        <Field label="Immunosuppression">
          <TextInput value={note.immunosuppression} onChange={(value) => set("immunosuppression", value)} placeholder="e.g. Tacrolimus 2 mg BD, MMF 1 g BD, methylprednisolone taper day 2" />
        </Field>
      </div>

      <div className="grid md:grid-cols-[3fr_1fr]">
        <div className="md:border-r md:border-[#c9d6d4]">
          <Box title="IV fluids next 24 hrs" className="border-b">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="text-xs italic text-[#5c6f6d]">
                  <tr>
                    <th className="pr-1 font-normal">Fluid</th>
                    <th className="w-20 pr-1 font-normal">Vol (mL)</th>
                    <th className="pr-1 font-normal">Add</th>
                    <th className="w-24 pr-1 font-normal">Dose</th>
                    <th className="w-20 pr-1 font-normal">d/min</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {note.ivFluids.map((row) => (
                    <tr key={row.id}>
                      {(["fluid", "volumeMl", "additive", "dose", "rate"] as const).map((key) => (
                        <td key={key} className="py-0.5 pr-1">
                          <input value={row[key]} onChange={(event) => setIv(row.id, { [key]: event.target.value })} className={ivCell} />
                        </td>
                      ))}
                      <td>
                        <button type="button" aria-label="Remove row" onClick={() => set("ivFluids", note.ivFluids.filter((item) => item.id !== row.id))} className="text-red-700">
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" onClick={() => set("ivFluids", [...note.ivFluids, blankIvRow()])} className="mt-1 text-xs text-[#0c6b66] underline">
              Add fluid
            </button>
          </Box>
          <Box title="Orders">{area("orders", 5, "Drug changes, levels, imaging, drains, mobilisation, referrals.")}</Box>
        </div>
        <div>
          <Box title="SIL/VSIL status" className="border-b">
            <Radio name={`sil-${note.id}`} value={note.silStatus} options={SIL_OPTIONS.map((item) => item.value)} onChange={(value) => set("silStatus", value)} />
          </Box>
          <Box title="Shift to" className="border-b">
            <Radio name={`shift-${note.id}`} value={note.shiftTo} options={SHIFT_OPTIONS} onChange={(value) => set("shiftTo", value)} />
          </Box>
          <Box title="Discharge" className="border-b">
            {line("discharge", "Date or not yet")}
            <div className="mt-1.5">{line("sickLeave", "Rec sick leave")}</div>
          </Box>
          <Box title="Signed">
            <TextInput value={note.author} onChange={(value) => set("author", value)} placeholder="Name" />
            <div className="mt-1.5">
              <Choice value={note.authorRole} options={ROLES} onChange={(value) => set("authorRole", value)} blank={null} />
            </div>
          </Box>
        </div>
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-[#d5e0de] px-4 py-3">
        <button
          type="button"
          disabled={!ready}
          onClick={() => onSave({ ...note, writtenAt: new Date().toISOString(), status: "awaiting_review", reviewedAt: null })}
          className="rounded bg-[#0c6b66] px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          Sign and submit for attending review
        </button>
        <button type="button" onClick={onCancel} className="rounded border border-[#d5e0de] bg-white px-4 py-2 text-sm">
          Cancel
        </button>
        {!ready ? <span className="text-xs text-[#5c6f6d]">Needs Progress, Orders, and a signature.</span> : null}
      </footer>
    </section>
  );
}

// ---------- Saved note ----------

function StatusBadge({ status }: { status: NoteStatus }) {
  const tone = status === "co_signed" ? "bg-emerald-100 text-emerald-900" : status === "returned" ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-950";
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${tone}`}>{NOTE_STATUS_LABELS[status]}</span>;
}

function Values({ fields, values }: { fields: TextField[]; values: Record<string, string> }) {
  const filled = fields.filter((field) => values[field.key]?.trim());
  if (!filled.length) return <span className="text-[#8a9a98]">Not recorded</span>;
  return (
    <span>
      {filled.map((field, index) => (
        <span key={field.key}>
          {index ? " · " : ""}
          <span className="text-[#5c6f6d]">{field.label}</span> {values[field.key]}
        </span>
      ))}
    </span>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-2">
      <span className="font-medium text-[#0c6b66]">{label}</span>
      <div className="whitespace-pre-wrap">{children}</div>
    </div>
  );
}

function NoteCard({ note }: { note: ProgressNote }) {
  const [attending, setAttending] = useState(note.attending);
  const [comment, setComment] = useState("");
  const [amending, setAmending] = useState(false);
  const review = (status: NoteStatus) =>
    saveProgressNote({
      ...note,
      status,
      attending: attending.trim(),
      attendingComment: comment.trim() || (status === "co_signed" ? note.attendingComment : ""),
      reviewedAt: new Date().toISOString(),
    });

  if (amending) {
    return (
      <NoteEditor
        note={note}
        onCancel={() => setAmending(false)}
        onSave={async (next) => {
          await saveProgressNote(next);
          setAmending(false);
        }}
      />
    );
  }

  const signs = [note.pallor && "Pallor", note.cyanosis && "Cyanosis", note.jaundice && "Jaundice", note.consciousness, note.generalOther].filter(Boolean).join(", ");
  const sil = SIL_OPTIONS.find((item) => item.value === note.silStatus)?.label ?? note.silStatus;
  const fluids = note.ivFluids.filter((row) => row.fluid.trim());

  return (
    <article className="rounded-md border border-[#d5e0de] bg-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e3ebe9] px-4 py-2">
        <div>
          <p className="text-sm font-semibold text-[#143331]">
            Post-op day {note.postOpDay} · {formatWhen(note.writtenAt)}
          </p>
          <p className="text-xs text-[#5c6f6d]">
            Signed {note.author}
            {note.authorRole ? `, ${note.authorRole}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {note.silStatus !== "Normal" ? <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-900">{note.silStatus}</span> : null}
          {note.shiftTo && note.shiftTo !== "Stay" ? <span className="rounded bg-[#eef3f2] px-2 py-0.5 text-xs">Shift to {note.shiftTo}</span> : null}
          <StatusBadge status={note.status} />
        </div>
      </header>
      <div className="space-y-1.5 px-4 py-3 text-sm">
        <Line label="Observations">
          <Values fields={VITAL_FIELDS} values={note.vitals} />
        </Line>
        {signs ? <Line label="General">{signs}</Line> : null}
        {note.intakeMl || note.outputMl ? (
          <Line label="Fluid balance">
            In {note.intakeMl || "–"} mL · Out {note.outputMl || "–"} mL
          </Line>
        ) : null}
        <Line label="Outputs">
          <Values fields={OUTPUT_FIELDS} values={note.outputs} />
        </Line>
        <Line label="Progress">{note.progress}</Line>
        {note.painControl || note.vomiting ? (
          <Line label="Pain, vomiting">
            {[note.painControl && `Pain control ${note.painControl.toLowerCase()}`, note.vomiting && `Vomiting: ${note.vomiting.toLowerCase()}`].filter(Boolean).join(" · ")}
          </Line>
        ) : null}
        {note.chest ? <Line label="Chest">{note.chest}</Line> : null}
        {note.abdomen ? <Line label="Abdomen">{note.abdomen}</Line> : null}
        {note.cvs ? <Line label="CVS">{note.cvs}</Line> : null}
        {note.cns ? <Line label="CNS">{note.cns}</Line> : null}
        {note.stools ? <Line label="Stools">{note.stools}</Line> : null}
        {note.wound ? <Line label="Wound">{note.wound}</Line> : null}
        <Line label="Graft">
          <Values fields={GRAFT_FIELDS[note.organ]} values={note.graft} />
        </Line>
        <Line label="Inv results">
          <Values fields={LAB_FIELDS} values={note.labs} />
          {note.investigations ? <span className="block">{note.investigations}</span> : null}
        </Line>
        {note.immunosuppression ? <Line label="Immunosupp.">{note.immunosuppression}</Line> : null}
        {fluids.length ? (
          <Line label="IV fluids 24 h">
            {fluids.map((row) => [row.fluid, row.volumeMl && `${row.volumeMl} mL`, row.additive && `+ ${row.additive}`, row.dose, row.rate && `${row.rate} d/min`].filter(Boolean).join(" ")).join("; ")}
          </Line>
        ) : null}
        <Line label="Orders">{note.orders}</Line>
        <Line label="SIL/VSIL">{sil}</Line>
        {note.discharge || note.sickLeave ? (
          <Line label="Discharge">{[note.discharge, note.sickLeave && `Sick leave: ${note.sickLeave}`].filter(Boolean).join(" · ")}</Line>
        ) : null}
      </div>
      <footer className="border-t border-[#e3ebe9] bg-[#f8faf9] px-4 py-3 text-sm">
        {note.status === "co_signed" ? (
          <p>
            <span className="font-medium">Co-signed by {note.attending}</span>, {note.reviewedAt ? formatWhen(note.reviewedAt) : ""}.
            {note.attendingComment ? <span className="mt-1 block">Attending comment: {note.attendingComment}</span> : null}
          </p>
        ) : note.status === "returned" ? (
          <div className="space-y-2">
            <p>
              <span className="font-medium">Returned by {note.attending}</span>, {note.reviewedAt ? formatWhen(note.reviewedAt) : ""}: {note.attendingComment}
            </p>
            <button type="button" onClick={() => setAmending(true)} className="rounded border border-[#0c6b66] bg-white px-3 py-1.5 text-[#0c6b66]">
              Amend and resubmit
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#0c6b66]">Attending review</p>
            <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
              <Field label="Attending">
                <TextInput value={attending} onChange={setAttending} placeholder="Name" />
              </Field>
              <Field label="Comments">
                <TextArea value={comment} onChange={setComment} rows={2} placeholder="Agree with plan, or what to change" />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!attending.trim()}
                onClick={() => review("co_signed")}
                className="rounded bg-emerald-700 px-3 py-1.5 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Co-sign
              </button>
              <button
                type="button"
                disabled={!attending.trim() || !comment.trim()}
                onClick={() => review("returned")}
                className="rounded bg-red-700 px-3 py-1.5 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Return with comments
              </button>
            </div>
          </div>
        )}
      </footer>
    </article>
  );
}

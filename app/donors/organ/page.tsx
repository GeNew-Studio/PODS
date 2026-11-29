"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Choice, Field, NumberInput, SavedNote, StoredImage, TextArea, TextInput } from "@/components/ClinicalFields";
import { Missing, PageIntro, Panel } from "@/components/ui";
import {
  ANATOMY_FIELDS,
  PERFUSION_FLUIDS,
  PERFUSION_ROUTES,
  PHOTO_VIEWS,
  SUITABILITY_CHECKS,
  VERDICT_LABELS,
  VESSEL_PROMPTS,
  blankOrganReport,
  type OrganReport,
  type OrganVerdict,
} from "@/lib/clinical";
import { useData } from "@/lib/client";
import { bloodLabel } from "@/lib/constants";
import { deleteFile, getDonor, getOrganReport, saveFile, saveOrganReport } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { getOrgan } from "@/lib/organs/registry";
import type { Donor } from "@/lib/types";

export default function OrganReportPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading organ report…</p>}>
      <OrganReportLoader />
    </Suspense>
  );
}

function OrganReportLoader() {
  const id = useSearchParams().get("id") ?? "";
  const data = useData(`organ-report:${id}`, async () => {
    const donor = await getDonor(id);
    return { donor, report: donor ? await getOrganReport(donor.id) : null };
  });
  if (!data) return <p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading organ report…</p>;
  if (!data.donor) return <Missing what="donor" />;
  return <OrganReportForm key={data.donor.id} donor={data.donor} initial={data.report ?? blankOrganReport(data.donor.id, data.donor.organ)} />;
}

const MAX_PHOTO_MB = 15;

function OrganReportForm({ donor, initial }: { donor: Donor; initial: OrganReport }) {
  const [report, setReport] = useState<OrganReport>(initial);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [uploadView, setUploadView] = useState(PHOTO_VIEWS[0]);
  const [error, setError] = useState<string | null>(null);
  const organ = getOrgan(donor.organ);
  const signed = Boolean(report.signedAt);
  const set = <K extends keyof OrganReport>(key: K, value: OrganReport[K]) => setReport((current) => ({ ...current, [key]: value }));

  const persist = async (next: OrganReport) => {
    setReport(next);
    await saveOrganReport(next);
    setSavedAt(new Date().toISOString());
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const added = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) {
        setError(`${file.name} is not an image.`);
        continue;
      }
      if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
        setError(`${file.name} is over ${MAX_PHOTO_MB} MB.`);
        continue;
      }
      const id = crypto.randomUUID();
      const storedName = `organ-photo:${donor.id}:${id}`;
      await saveFile(storedName, file);
      added.push({ id, storedName, fileName: file.name, view: uploadView, caption: "", addedAt: new Date().toISOString() });
    }
    if (added.length) await persist({ ...report, photos: [...report.photos, ...added] });
  };

  const removePhoto = async (photoId: string) => {
    const photo = report.photos.find((item) => item.id === photoId);
    if (!photo) return;
    await deleteFile(photo.storedName);
    await persist({ ...report, photos: report.photos.filter((item) => item.id !== photoId) });
  };

  const updatePhoto = (photoId: string, patch: { view?: string; caption?: string }) =>
    set(
      "photos",
      report.photos.map((item) => (item.id === photoId ? { ...item, ...patch } : item)),
    );

  const checksDone = SUITABILITY_CHECKS.filter((check) => report.checklist[check.key]).length;
  const canSign = Boolean(report.verdict && report.signedBy.trim() && report.surgeon.trim()) && (report.verdict === "suitable" || report.verdictReason.trim());

  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <Link href={`/donors/view?id=${donor.id}`} className="text-sm text-[#0c6b66]">
        ← {donor.name}
      </Link>
      <PageIntro
        eyebrow={`Organ retrieval report · ${organ.label}`}
        title={donor.name}
        text={`Completed by the retrieving surgeon at ${donor.hospital}. Records the organ as retrieved: anatomy, vessels divided, damage, perfusion, photographs from several angles, and whether the organ is suitable for transplant. Modelled on the UK HTA-A organ form.`}
        action={
          <div className="flex items-center gap-3">
            <SavedNote at={savedAt} />
            {signed ? (
              <button type="button" onClick={() => persist({ ...report, signedAt: null })} className="rounded border border-[#0c6b66] px-3 py-2 text-sm text-[#0c6b66]">
                Amend report
              </button>
            ) : (
              <button type="button" onClick={() => persist(report)} className="rounded bg-[#0c6b66] px-4 py-2 text-sm font-medium text-white">
                Save draft
              </button>
            )}
          </div>
        }
      />
      {signed ? (
        <p className="rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Signed by {report.signedBy} on {formatWhen(report.signedAt!)}. Verdict: {VERDICT_LABELS[report.verdict!]}. Choose Amend report to change it.
        </p>
      ) : null}

      <Panel title="Retrieval">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Donor">
            <p className="mt-1 text-sm">
              {donor.name} · {bloodLabel(donor)} · {donor.age} y · {donor.circulatoryDeath ? "DCD" : "DBD"}
            </p>
          </Field>
          <Field label="Cross-clamp time">
            <TextInput type="datetime-local" value={report.crossClampAt} onChange={(value) => set("crossClampAt", value)} disabled={signed} />
          </Field>
          <Field label="Retrieving surgeon">
            <TextInput value={report.surgeon} onChange={(value) => set("surgeon", value)} disabled={signed} placeholder="Name and grade" />
          </Field>
          <Field label="Retrieval team">
            <TextInput value={report.team} onChange={(value) => set("team", value)} disabled={signed} placeholder="Assistant, scrub nurse, perfusionist" />
          </Field>
          <Field label="Preservation fluid">
            <Choice value={report.perfusionFluid} options={PERFUSION_FLUIDS[donor.organ]} onChange={(value) => set("perfusionFluid", value)} blank={null} disabled={signed} />
          </Field>
          <Field label="Volume (L)">
            <NumberInput value={report.perfusionVolumeL} onChange={(value) => set("perfusionVolumeL", value)} disabled={signed} placeholder="e.g. 4" />
          </Field>
          <Field label="Perfusion route" wide>
            <Choice value={report.perfusionRoute} options={PERFUSION_ROUTES[donor.organ]} onChange={(value) => set("perfusionRoute", value)} blank={null} disabled={signed} />
          </Field>
        </div>
      </Panel>

      <Panel title="Anatomy and vessels">
        <div className="grid gap-3 sm:grid-cols-2">
          {ANATOMY_FIELDS[donor.organ].map((field) => (
            <Field key={field.key} label={field.label}>
              <Choice
                value={report.anatomy[field.key] ?? ""}
                options={field.options}
                onChange={(value) => set("anatomy", { ...report.anatomy, [field.key]: value })}
                disabled={signed}
              />
            </Field>
          ))}
          <Field label="Vessels and structures divided" hint="Which arteries, veins, and ducts were ligated or divided to free the organ, and where." wide>
            <TextArea value={report.vessels} onChange={(value) => set("vessels", value)} rows={4} placeholder={VESSEL_PROMPTS[donor.organ]} disabled={signed} />
          </Field>
        </div>
      </Panel>

      <Panel title="Damage and biopsy">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Retrieval damage">
            <Choice
              value={report.damage}
              options={[
                { value: "none", label: "None" },
                { value: "minor", label: "Minor, repairable" },
                { value: "major", label: "Major" },
              ]}
              onChange={(value) => set("damage", value as OrganReport["damage"])}
              blank={null}
              disabled={signed}
            />
          </Field>
          <Field label="Biopsy taken">
            <Choice
              value={report.biopsy ? "yes" : "no"}
              options={[
                { value: "no", label: "No" },
                { value: "yes", label: "Yes, sent to pathology" },
              ]}
              onChange={(value) => set("biopsy", value === "yes")}
              blank={null}
              disabled={signed}
            />
          </Field>
          {report.damage !== "none" ? (
            <Field label="Damage detail" wide>
              <TextArea value={report.damageDetail} onChange={(value) => set("damageDetail", value)} placeholder="Site, size, and any repair done" disabled={signed} />
            </Field>
          ) : null}
          {report.biopsy ? (
            <Field label="Biopsy result" wide>
              <TextInput value={report.biopsyResult} onChange={(value) => set("biopsyResult", value)} placeholder="Frozen section result when reported" disabled={signed} />
            </Field>
          ) : null}
        </div>
      </Panel>

      <Panel title="Operative notes">
        <TextArea
          value={report.operativeNotes}
          onChange={(value) => set("operativeNotes", value)}
          rows={6}
          placeholder="Incision, findings on opening, dissection, cannulation, cross-clamp, cold flush, explant sequence, back-table work, and packaging."
          disabled={signed}
        />
      </Panel>

      <Panel title={`Photographs · ${report.photos.length}`}>
        {!signed ? (
          <div className="mb-3 flex flex-wrap items-end gap-3 text-sm">
            <Field label="View for new photos">
              <Choice value={uploadView} options={PHOTO_VIEWS} onChange={setUploadView} blank={null} />
            </Field>
            <label className="cursor-pointer rounded bg-[#0c6b66] px-3 py-2 font-medium text-white">
              Upload photos
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(event) => {
                  addPhotos(event.target.files);
                  event.target.value = "";
                }}
              />
            </label>
            <span className="text-xs text-[#5c6f6d]">Several at once is fine. Kept in this browser only, up to {MAX_PHOTO_MB} MB each.</span>
          </div>
        ) : null}
        {error ? <p className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}
        {report.photos.length === 0 ? (
          <p className="text-sm text-[#5c6f6d]">No photographs yet. Take the anterior and posterior surfaces and the hilum at least.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {report.photos.map((photo) => (
              <li key={photo.id} className="overflow-hidden rounded border border-[#d5e0de]">
                <StoredImage storedName={photo.storedName} alt={`${photo.view}: ${photo.caption || photo.fileName}`} className="h-48 w-full" />
                <div className="space-y-2 p-2">
                  <Choice value={photo.view} options={PHOTO_VIEWS} onChange={(value) => updatePhoto(photo.id, { view: value })} blank={null} disabled={signed} />
                  <TextInput value={photo.caption} onChange={(value) => updatePhoto(photo.id, { caption: value })} placeholder="Caption" disabled={signed} />
                  <div className="flex items-center justify-between text-xs text-[#5c6f6d]">
                    <span className="truncate" title={photo.fileName}>
                      {photo.fileName}
                    </span>
                    {!signed ? (
                      <button type="button" onClick={() => removePhoto(photo.id)} className="text-red-700 underline">
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={`Suitability · ${checksDone} of ${SUITABILITY_CHECKS.length} checks`}>
        <ul className="mb-4 space-y-1.5 text-sm">
          {SUITABILITY_CHECKS.map((check) => (
            <li key={check.key}>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={Boolean(report.checklist[check.key])}
                  disabled={signed}
                  onChange={(event) => set("checklist", { ...report.checklist, [check.key]: event.target.checked })}
                />
                <span>{check.label}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Verdict">
            <Choice
              value={report.verdict ?? ""}
              options={(Object.keys(VERDICT_LABELS) as OrganVerdict[]).map((value) => ({ value, label: VERDICT_LABELS[value] }))}
              onChange={(value) => set("verdict", (value || null) as OrganVerdict | null)}
              disabled={signed}
            />
          </Field>
          <Field label="Signed by" hint="Retrieving surgeon's name">
            <TextInput value={report.signedBy} onChange={(value) => set("signedBy", value)} disabled={signed} />
          </Field>
          {report.verdict && report.verdict !== "suitable" ? (
            <Field label={report.verdict === "conditional" ? "Conditions" : "Reason not suitable"} wide>
              <TextArea value={report.verdictReason} onChange={(value) => set("verdictReason", value)} disabled={signed} />
            </Field>
          ) : null}
        </div>
        {report.verdict && checksDone < SUITABILITY_CHECKS.length && report.verdict !== "not_suitable" ? (
          <p className="mt-3 text-sm text-amber-900">Some checks are not ticked. Explain in the operative notes or conditions before signing.</p>
        ) : null}
        {!signed ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!canSign}
              onClick={() => persist({ ...report, signedAt: new Date().toISOString() })}
              className="rounded bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Sign report
            </button>
            {!canSign ? <span className="text-xs text-[#5c6f6d]">Needs the retrieving surgeon, a verdict, a signature, and a reason unless suitable.</span> : null}
          </div>
        ) : null}
        <p className="mt-3 text-xs text-[#5c6f6d]">
          Record only. The verdict is shown on the donor, match, and offer pages for the implanting team. It does not change the match score.
        </p>
      </Panel>
    </main>
  );
}

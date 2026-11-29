"use client";

import Link from "next/link";
import { StoredImage } from "@/components/ClinicalFields";
import { Panel } from "@/components/ui";
import { VERDICT_LABELS, type OrganReport, type OrganVerdict } from "@/lib/clinical";
import { useData } from "@/lib/client";
import { getOrganReport } from "@/lib/db";
import { formatWhen } from "@/lib/format";

export function VerdictBadge({ verdict, signed }: { verdict: OrganVerdict | null; signed: boolean }) {
  if (!verdict) return <span className="rounded bg-[#eef3f2] px-2 py-0.5 text-xs font-medium text-[#143331]">No verdict yet</span>;
  const tone =
    verdict === "suitable" ? "bg-emerald-100 text-emerald-900" : verdict === "conditional" ? "bg-amber-100 text-amber-950" : "bg-red-100 text-red-900";
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${tone}`}>
      {VERDICT_LABELS[verdict]}
      {signed ? "" : " · draft"}
    </span>
  );
}

// Organ retrieval report summary for the donor, match, and offer pages.
export function OrganReportSummary({ donorId, editable = false }: { donorId: string; editable?: boolean }) {
  const report = useData<OrganReport | null>(`organ-summary:${donorId}`, () => getOrganReport(donorId));
  if (report === undefined) return null;
  return (
    <Panel title="Organ retrieval report">
      {!report ? (
        <p className="text-sm text-[#5c6f6d]">
          The retrieving surgeon has not filed a report yet.{" "}
          {editable ? (
            <Link href={`/donors/organ?id=${donorId}`} className="font-medium text-[#0c6b66] underline">
              Start the organ report
            </Link>
          ) : null}
        </p>
      ) : (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <VerdictBadge verdict={report.verdict} signed={Boolean(report.signedAt)} />
            {report.signedAt ? (
              <span className="text-[#5c6f6d]">
                Signed by {report.signedBy}, {formatWhen(report.signedAt)}
              </span>
            ) : (
              <span className="text-[#5c6f6d]">Not signed</span>
            )}
            <Link href={`/donors/organ?id=${donorId}`} className="ml-auto font-medium text-[#0c6b66] underline">
              {editable ? "Open organ report" : "View full report"}
            </Link>
          </div>
          {report.verdictReason ? <p>{report.verdictReason}</p> : null}
          <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            <Row label="Surgeon" value={report.surgeon || "Not recorded"} />
            <Row label="Preservation" value={`${report.perfusionFluid}${report.perfusionVolumeL ? `, ${report.perfusionVolumeL} L` : ""}`} />
            <Row label="Damage" value={report.damage === "none" ? "None" : `${report.damage}: ${report.damageDetail || "see report"}`} />
            <Row label="Photographs" value={String(report.photos.length)} />
          </dl>
          {report.photos.length ? (
            <ul className="flex gap-2 overflow-x-auto">
              {report.photos.slice(0, 6).map((photo) => (
                <li key={photo.id} className="shrink-0 text-center text-xs text-[#5c6f6d]">
                  <StoredImage storedName={photo.storedName} alt={photo.view} className="h-20 w-28 rounded" />
                  <span className="mt-0.5 block w-28 truncate">{photo.view}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </Panel>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2">
      <dt className="text-[#5c6f6d]">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

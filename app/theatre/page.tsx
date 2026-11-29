"use client";

import Link from "next/link";
import { Suspense } from "react";
import { PageIntro, Panel, TransportStatusPill } from "@/components/ui";
import { countSummary } from "@/lib/clinical";
import { useData } from "@/lib/client";
import { listMatches, listOperativeReports, listProgressNotes, listTransports } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { getOrgan } from "@/lib/organs/registry";

export default function TheatrePage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading theatre…</p>}>
      <Theatre />
    </Suspense>
  );
}

function Theatre() {
  const data = useData("theatre", () => Promise.all([listMatches(), listTransports(), listOperativeReports(), listProgressNotes()]));
  if (!data) return <p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading theatre…</p>;
  const [matches, jobs, reports, notes] = data;
  const accepted = matches.filter((match) => match.decisionStatus === "accepted" && match.offeredRecipientId);
  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <PageIntro
        eyebrow="Implant theatre and ward"
        title="Theatre"
        text="Every accepted organ. The operating surgeon files the operative report with the count sheet and materials used. Once surgery is finished, the medical team writes daily progress notes for the attending to co-sign."
      />
      <Panel title={`Accepted organs · ${accepted.length}`}>
        {accepted.length === 0 ? (
          <p className="text-sm text-[#5c6f6d]">No offer has been accepted yet. Accept an offer from a match to start.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-[#5c6f6d]">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Recipient</th>
                  <th className="py-1.5 pr-3 font-medium">Organ and donor</th>
                  <th className="py-1.5 pr-3 font-medium">Transport</th>
                  <th className="py-1.5 pr-3 font-medium">Operative report</th>
                  <th className="py-1.5 font-medium">Progress notes</th>
                </tr>
              </thead>
              <tbody>
                {accepted.map((match) => {
                  const recipient = match.eligible.find((row) => row.recipientId === match.offeredRecipientId);
                  const job = jobs.find((item) => item.matchId === match.id);
                  const report = reports.find((item) => item.matchId === match.id);
                  const own = notes.filter((note) => note.matchId === match.id);
                  const awaiting = own.filter((note) => note.status === "awaiting_review").length;
                  const summary = report ? countSummary(report.counts) : null;
                  return (
                    <tr key={match.id} className="border-t border-[#d5e0de] align-top">
                      <td className="py-2 pr-3 font-medium">{recipient?.recipientName ?? "Recipient"}</td>
                      <td className="py-2 pr-3">
                        {getOrgan(match.organ).label} · {match.donorName}
                        <span className="block text-xs text-[#5c6f6d]">Accepted {match.decidedAt ? formatWhen(match.decidedAt) : ""}</span>
                      </td>
                      <td className="py-2 pr-3">
                        {job ? (
                          <Link href={`/logistics/view?match=${match.id}`}>
                            <TransportStatusPill status={job.status} />
                          </Link>
                        ) : (
                          <Link href={`/logistics/view?match=${match.id}`} className="text-[#0c6b66] underline">
                            Plan transport
                          </Link>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        <Link href={`/theatre/view?match=${match.id}`} className="font-medium text-[#0c6b66] underline">
                          {!report ? "Start report" : report.status === "completed" ? "Completed" : "Draft"}
                        </Link>
                        {summary ? (
                          <span className={`block text-xs ${summary.discrepancy ? "text-red-800" : "text-[#5c6f6d]"}`}>
                            Count: {summary.correct} correct, {summary.discrepancy} discrepancy, {summary.pending} pending
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2">
                        {report?.status === "completed" ? (
                          <Link href={`/theatre/notes?match=${match.id}`} className="font-medium text-[#0c6b66] underline">
                            {own.length} {own.length === 1 ? "note" : "notes"}{awaiting ? ` · ${awaiting} awaiting review` : ""}
                          </Link>
                        ) : (
                          <span className="text-xs text-[#5c6f6d]">After surgery is finished</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </main>
  );
}

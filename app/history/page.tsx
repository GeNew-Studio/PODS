"use client";

import Link from "next/link";
import { Fragment, Suspense, useEffect, useState } from "react";
import { ShipmentTimeline } from "@/components/ShipmentTimeline";
import { PageIntro, Panel, TransportStatusPill } from "@/components/ui";
import { useData } from "@/lib/client";
import { listMatches, listTransports, saveTransport } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { hasArrived, positionAt, settleJob, simMinutes, type TransportJob } from "@/lib/logistics";

export default function HistoryPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading history…</p>}>
      <History />
    </Suspense>
  );
}

function History() {
  const data = useData("history", () => Promise.all([listMatches(), listTransports()]));
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return <p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading history…</p>;
  const [matches, jobs] = data;
  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <PageIntro
        title="History"
        text="Each run keeps the score that was shown at the time. Later edits do not rewrite it. For an accepted organ, open Track to follow the shipment."
      />
      <Panel>
        {matches.length === 0 ? (
          <p className="text-sm text-[#5c6f6d]">No matches yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-[#5c6f6d]">
              <tr>
                <th className="py-2 pr-3 font-medium">When</th>
                <th className="py-2 pr-3 font-medium">Donor</th>
                <th className="py-2 pr-3 font-medium">Top score</th>
                <th className="py-2 pr-3 font-medium">Decision</th>
                <th className="py-2 font-medium">Shipment</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((match) => {
                const job = jobs.find((item) => item.matchId === match.id);
                const expanded = open === match.id && job;
                return (
                  <Fragment key={match.id}>
                    <tr className={`border-t border-[#d5e0de] ${expanded ? "bg-[#f3f8f7]" : ""}`}>
                      <td className="py-2 pr-3">{formatWhen(match.createdAt)}</td>
                      <td className="py-2 pr-3">
                        <Link href={`/matches/view?id=${match.id}`} className="font-medium text-[#0c6b66]">
                          {match.donorName}
                        </Link>
                        <span className="block text-xs capitalize text-[#5c6f6d]">{match.organ}</span>
                      </td>
                      <td className="py-2 pr-3">{match.top[0]?.score ?? "—"}</td>
                      <td className="py-2 pr-3 capitalize">
                        {match.decisionStatus ? (
                          <Link href={`/offers/view?id=${match.id}`} className="font-medium text-[#0c6b66] underline">
                            {match.decisionStatus}
                          </Link>
                        ) : (
                          "None"
                        )}
                      </td>
                      <td className="py-2">
                        {job ? (
                          <button
                            type="button"
                            onClick={() => setOpen(expanded ? null : match.id)}
                            aria-expanded={Boolean(expanded)}
                            className="flex items-center gap-2"
                          >
                            <TransportStatusPill status={job.status} />
                            <span className="text-[#0c6b66] underline">{expanded ? "Hide" : "Track"}</span>
                          </button>
                        ) : match.decisionStatus === "accepted" ? (
                          <Link href={`/logistics/view?match=${match.id}`} className="text-[#0c6b66] underline">
                            Plan transport
                          </Link>
                        ) : (
                          <span className="text-xs text-[#8a9a98]">After acceptance</span>
                        )}
                      </td>
                    </tr>
                    {expanded ? (
                      <tr className="bg-[#f3f8f7]">
                        <td colSpan={5} className="px-2 pb-3">
                          <LiveTimeline job={job} />
                          <Link href={`/logistics/view?match=${match.id}`} className="mt-2 inline-block text-[#0c6b66] underline">
                            Open the map and controls in Logistics
                          </Link>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>
    </main>
  );
}

// Same shipment timeline as the Logistics tracker, kept live with its own clock.
function LiveTimeline({ job }: { job: TransportJob }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const minutes = simMinutes(job, now);
  const arrived = hasArrived(job, now);
  useEffect(() => {
    // Record the arrival here too, as the Logistics tracker does.
    if (arrived) saveTransport(settleJob(job, Date.now()));
  }, [arrived, job]);
  const position = positionAt(job.plan, minutes);
  const leg = job.plan.legs[position.legIndex];
  return <ShipmentTimeline job={job} minutes={minutes} at={position.at} air={leg.kind === "air"} nowMs={now} />;
}

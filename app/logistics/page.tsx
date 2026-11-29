"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { ClusterLegend, TransportMap, type MapVehicle } from "@/components/TransportMap";
import { ClockBadge, PageIntro, Panel, TransportStatusPill } from "@/components/ui";
import { useData } from "@/lib/client";
import { listMatches, listTransports, saveTransport } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { allHospitals, awaitingReceipt, formatMinutes, hasArrived, modeLabel, positionAt, settleJob, simMinutes } from "@/lib/logistics";
import { getOrgan } from "@/lib/organs/registry";

export default function LogisticsPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading logistics…</p>}>
      <Logistics />
    </Suspense>
  );
}

function Logistics() {
  const data = useData("logistics", () => Promise.all([listMatches(), listTransports()]));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 2000);
    return () => window.clearInterval(timer);
  }, []);
  const arrivedJob = data?.[1].find((job) => hasArrived(job, now));
  useEffect(() => {
    // A shipment that reaches theatre while this list is open is recorded as delivered.
    if (arrivedJob) saveTransport(settleJob(arrivedJob, Date.now()));
  }, [arrivedJob]);
  if (!data) return <p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading logistics…</p>;
  const [matches, jobs] = data;
  const withJob = new Set(jobs.map((job) => job.matchId));
  const waiting = matches.filter((match) => match.decisionStatus === "accepted" && !withJob.has(match.id));
  const hospitals = allHospitals();
  const live = jobs.filter((job) => job.status === "en_route");
  const vehicles: MapVehicle[] = live.map((job) => {
    const position = positionAt(job.plan, simMinutes(job, now));
    const leg = job.plan.legs[position.legIndex];
    return { id: job.id, at: position.at, label: `${getOrgan(job.organ).label} · ${job.donorName}`, air: leg.kind === "air" };
  });

  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <PageIntro
        eyebrow="Transport logistics"
        title="Logistics"
        text="Plan the fastest route from the donor hospital, airport, or border crossing to the implant theatre, then follow the organ on the map. Queen Mary Hospital is the default destination. Tracking is simulated; no GPS is connected."
      />
      <div className="space-y-2">
        <TransportMap
          plans={live.map((job) => job.plan)}
          places={[]}
          backgroundPlaces={hospitals}
          vehicles={vehicles}
          fitKey={`all:${live.map((job) => job.id).join(",")}`}
          height={420}
        />
        <ClusterLegend />
        <p className="text-xs text-[#5c6f6d]">
          {hospitals.length} hospitals in 7 PODS cluster zones. Hover a dot for its name. Organs on the move appear as AMB or AIR markers.
        </p>
      </div>

      <Panel title="Accepted offers awaiting transport">
        {waiting.length === 0 ? (
          <p className="text-sm text-[#5c6f6d]">No accepted offers are waiting. Accept an offer from a match run to plan its transport.</p>
        ) : (
          <ul className="divide-y divide-[#d5e0de] text-sm">
            {waiting.map((match) => {
              const row = match.eligible.find((item) => item.recipientId === match.offeredRecipientId);
              return (
                <li key={match.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span className="font-medium">{getOrgan(match.organ).label}</span> · {match.donorName} → {row?.recipientName ?? "Recipient"}
                    {match.decidedAt ? <span className="text-[#5c6f6d]"> · accepted {formatWhen(match.decidedAt)}</span> : null}
                  </span>
                  <Link href={`/logistics/view?match=${match.id}`} className="rounded bg-[#0c6b66] px-3 py-1.5 font-medium text-white">
                    Plan transport
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Transport jobs">
        {jobs.length === 0 ? (
          <p className="text-sm text-[#5c6f6d]">No transport has been dispatched yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-[#5c6f6d]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Organ</th>
                  <th className="py-2 pr-3 font-medium">From</th>
                  <th className="py-2 pr-3 font-medium">Mode</th>
                  <th className="py-2 pr-3 font-medium">Time left</th>
                  <th className="py-2 pr-3 font-medium">Cold time</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => {
                  const minutes = simMinutes(job, now);
                  const cold = job.coldAtStartHours + minutes / 60;
                  const tone = cold > job.coldLimitHours ? "late" : cold > job.coldLimitHours * 0.8 ? "soon" : "ok";
                  return (
                    <tr key={job.id} className="border-t border-[#d5e0de]">
                      <td className="py-2 pr-3">
                        <span className="font-medium">{getOrgan(job.organ).label}</span>
                        <span className="block text-xs text-[#5c6f6d]">
                          {job.donorName} → {job.recipientName}
                        </span>
                      </td>
                      <td className="py-2 pr-3">{job.originName}</td>
                      <td className="py-2 pr-3">{modeLabel(job.plan.mode)}</td>
                      <td className="py-2 pr-3 font-mono">{job.status === "delivered" ? "Arrived" : awaitingReceipt(job, now) ? "Awaiting receipt" : formatMinutes(job.plan.minutes - minutes)}</td>
                      <td className="py-2 pr-3">
                        <ClockBadge tone={tone}>
                          {cold.toFixed(1)} / {job.coldLimitHours} h
                        </ClockBadge>
                      </td>
                      <td className="py-2 pr-3">
                        <TransportStatusPill status={job.status} />
                      </td>
                      <td className="py-2 text-right">
                        <Link href={`/logistics/view?match=${job.matchId}`} className="font-medium text-[#0c6b66] underline">
                          Track
                        </Link>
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

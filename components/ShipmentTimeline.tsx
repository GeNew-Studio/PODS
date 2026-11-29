"use client";

import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/ui";
import { haversineKm, needsReceipt, type LatLng, type TransportJob } from "@/lib/logistics";
import { MILESTONE_LABELS, TRACKING_ASSUMPTIONS, buildEvents, cachedStreet, lookupStreet, scenarioTime, type TrackEvent } from "@/lib/tracking";

function clockText(date: Date | null): string {
  if (!date) return "";
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function dateText(date: Date | null): string {
  if (!date) return "";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

// Street for a fixed point, looked up once.
function useStreet(point: LatLng | null): string | null | undefined {
  const [street, setStreet] = useState<{ key: string; value: string | null } | null>(null);
  const key = point ? `${point[0]},${point[1]}` : "";
  useEffect(() => {
    if (!point) return;
    let active = true;
    lookupStreet(point).then((value) => {
      if (active) setStreet({ key, value });
    });
    return () => {
      active = false;
    };
    // point follows key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!point) return null;
  if (street?.key === key) return street.value;
  return cachedStreet(point);
}

// Street under a moving vehicle. Looks up again only after it has moved 150 m and 4 s have passed.
function useLiveStreet(at: LatLng, enabled: boolean): { street: string | null; checkedAt: number | null } {
  const [state, setState] = useState<{ street: string | null; checkedAt: number | null }>({ street: null, checkedAt: null });
  const last = useRef<{ at: LatLng; time: number } | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const now = Date.now();
    if (last.current && (haversineKm(last.current.at, at) < 0.15 || now - last.current.time < 4000)) return;
    last.current = { at, time: now };
    // The position changes every second, so the lookup is not cancelled on the next render.
    lookupStreet(at).then((street) => {
      if (!mounted.current) return;
      // Keep the last known street when the lookup fails or the point is over water.
      setState((current) => ({ street: street ?? current.street, checkedAt: Date.now() }));
    });
  }, [at, enabled]);
  return state;
}

export function ShipmentTimeline({
  job,
  minutes,
  at,
  air,
  nowMs,
}: {
  job: TransportJob;
  minutes: number;
  at: LatLng;
  air: boolean;
  // Wall-clock time of this render, from the parent's ticking clock.
  nowMs: number;
}) {
  const delivered = job.status === "delivered";
  const moving = job.status === "en_route" && minutes < job.plan.minutes;
  // After delivery the organ's clock stops, but the samples are still at the lab, so their
  // clock keeps running at the same simulation speed from the moment of arrival.
  const sinceDelivery = delivered && job.deliveredAt ? Math.max(0, ((nowMs - new Date(job.deliveredAt).getTime()) / 60000) * job.speed) : 0;
  const clock = delivered ? job.plan.minutes + sinceDelivery : minutes;
  const events = buildEvents(job);
  // A shipment marked delivered early has finished every organ step.
  // An in-hospital transfer has not arrived until the theatre team confirms receipt.
  const holdArrival = needsReceipt(job) && !delivered;
  const done = (event: TrackEvent) =>
    (delivered && event.track === "organ") || (event.at <= clock && !(holdArrival && event.milestone === "arrived"));
  const milestones = events.filter((event) => event.milestone);
  const live = useLiveStreet(at, moving);
  const past = events.filter(done).reverse();
  const next = events.find((event) => !done(event));
  const currentIndex = milestones.reduce((last, event, index) => (done(event) ? index : last), -1);
  const share = milestones.length > 1 ? Math.max(0, currentIndex) / (milestones.length - 1) : 1;
  const arrived = delivered || (!holdArrival && minutes >= job.plan.minutes);
  const awaitingTeam = holdArrival && minutes >= job.plan.minutes;
  const summary = awaitingTeam
    ? { tone: "border-amber-200 bg-amber-50 text-amber-950", text: "Organ box is at the theatre. Waiting for the theatre team to confirm receipt." }
    : !next
    ? { tone: "border-emerald-200 bg-emerald-50 text-emerald-900", text: "Shipment complete. The organ is in theatre and the crossmatch has been reported." }
    : arrived
      ? {
          tone: "border-amber-200 bg-amber-50 text-amber-950",
          text: `Organ delivered. Waiting for the HLA laboratory: ${next.title.toLowerCase()} expected at ${clockText(scenarioTime(job, next.at))}.`,
        }
      : null;

  return (
    <Panel title="Shipment tracking">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <p className="font-mono text-xs text-[#5c6f6d]">Waybill PODS-{job.id.slice(0, 8).toUpperCase()}</p>
        <p className="text-xs text-[#5c6f6d]">Scenario clock, counted from dispatch at {clockText(scenarioTime(job, 0))}</p>
      </div>

      <div className="relative mt-4 mb-6 px-3">
        <div className="absolute top-3 right-6 left-6 h-1 rounded bg-[#e3ebe9]" />
        <div className="absolute top-3 left-6 h-1 rounded bg-[#d8262b] transition-all" style={{ width: `calc((100% - 3rem) * ${share})` }} />
        <ol className="relative flex justify-between">
          {milestones.map((event, index) => {
            const reached = done(event);
            const current = index === currentIndex && Boolean(next);
            return (
              <li key={event.milestone} className="flex w-20 flex-col items-center text-center sm:w-28">
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-semibold ${
                    reached ? "border-[#d8262b] bg-[#d8262b] text-white" : "border-[#c9d6d4] bg-white text-[#8a9a98]"
                  } ${current ? "ring-4 ring-red-100" : ""}`}
                >
                  {reached ? "✓" : index + 1}
                </span>
                <span className={`mt-1.5 text-xs leading-tight ${reached ? "font-medium text-[#143331]" : "text-[#8a9a98]"}`}>
                  {MILESTONE_LABELS[event.milestone!]}
                </span>
                <span className="text-[11px] text-[#8a9a98]">{reached ? clockText(scenarioTime(job, event.at)) : `ETA ${clockText(scenarioTime(job, event.at))}`}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {summary ? <p className={`mb-4 rounded border px-3 py-2 text-sm font-medium ${summary.tone}`}>{summary.text}</p> : null}

      {moving ? (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-red-900">Organ now</p>
          <p className="font-medium text-[#143331]">
            {air ? "Airborne over " : "On "}
            {live.street ?? (live.checkedAt ? "an unnamed road" : "looking up street…")}
          </p>
          <p className="text-xs text-[#5c6f6d]">
            {at[0].toFixed(5)}, {at[1].toFixed(5)}
            {next ? ` · next: ${next.title} at ${clockText(scenarioTime(job, next.at))}` : ""}
          </p>
        </div>
      ) : null}

      <ol className="relative space-y-0 border-l-2 border-[#e3ebe9] pl-5">
        {next ? <EventRow job={job} event={next} upcoming /> : null}
        {past.map((event, index) => (
          <EventRow key={`${event.at}-${event.title}`} job={job} event={event} latest={index === 0} />
        ))}
      </ol>

      <p className="mt-3 text-xs text-[#5c6f6d]">
        Street names from OpenStreetMap (Nominatim), looked up from the simulated position. PODS assumptions: samples go to the Hong Kong
        Red Cross Blood Transfusion Service HLA laboratory and the crossmatch is reported {TRACKING_ASSUMPTIONS.crossmatchMin} min after
        they arrive. Not agreed with the service.
      </p>
    </Panel>
  );
}

function EventRow({ job, event, latest, upcoming }: { job: TransportJob; event: TrackEvent; latest?: boolean; upcoming?: boolean }) {
  const looked = useStreet(event.address ? null : event.point);
  const street = event.address ?? looked;
  const time = scenarioTime(job, event.at);
  return (
    <li className={`relative pb-4 ${upcoming ? "opacity-60" : ""}`}>
      <span
        className={`absolute top-1 -left-[1.6rem] h-3 w-3 rounded-full border-2 ${
          latest ? "border-[#d8262b] bg-[#d8262b]" : upcoming ? "border-[#c9d6d4] bg-white" : "border-[#8a9a98] bg-white"
        }`}
      />
      <div className="grid gap-x-4 sm:grid-cols-[6rem_1fr]">
        <p className={`text-sm ${latest ? "font-semibold text-[#d8262b]" : "text-[#5c6f6d]"}`}>
          {upcoming ? "Expected " : ""}
          {clockText(time)}
          <span className="block text-xs font-normal text-[#8a9a98]">{dateText(time)}</span>
        </p>
        <div className="text-sm">
          <p className={latest ? "font-semibold text-[#143331]" : "text-[#143331]"}>
            {event.title}
            {event.track === "sample" ? <span className="ml-2 rounded bg-[#eef3f2] px-1.5 py-px text-[11px] text-[#5c6f6d]">Samples</span> : null}
          </p>
          <p className="text-xs text-[#5c6f6d]">
            {event.place}
            {street ? ` · ${street}` : street === undefined && event.point && !event.address ? " · looking up street…" : ""}
          </p>
        </div>
      </div>
    </li>
  );
}

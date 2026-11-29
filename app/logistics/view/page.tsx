"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ShipmentTimeline } from "@/components/ShipmentTimeline";
import { ClusterLegend, TransportMap, type MapVehicle } from "@/components/TransportMap";
import { ClockBadge, Missing, Modal, PageIntro, Panel, TransportStatusPill } from "@/components/ui";
import { useData } from "@/lib/client";
import { deleteTransport, findTransportForMatch, getDonor, getMatch, saveTransport } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import {
  ASSUMPTIONS,
  CLUSTER_COLOURS,
  ENTRY_POINTS,
  HELIPADS,
  allHospitals,
  coldLimitHours,
  findPlace,
  formatMinutes,
  awaitingReceipt,
  hasArrived,
  hospitalPlace,
  implantPlace,
  localPlan,
  modeLabel,
  needsReceipt,
  planRoutes,
  positionAt,
  simMinutes,
  type Place,
  type RoutePlan,
  type TransportJob,
} from "@/lib/logistics";
import { getOrgan } from "@/lib/organs/registry";
import type { Donor, MatchRecord } from "@/lib/types";

export default function LogisticsJobPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading transport…</p>}>
      <JobDetail />
    </Suspense>
  );
}

function JobDetail() {
  const params = useSearchParams();
  const matchId = params.get("match") ?? "";
  const data = useData(`transport:${matchId}`, async () => {
    const match = await getMatch(matchId);
    if (!match) return { match: null, donor: null, job: null };
    const [donor, job] = await Promise.all([getDonor(match.donorId), findTransportForMatch(matchId)]);
    return { match, donor, job };
  });
  if (!data) return <p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading transport…</p>;
  const { match, donor, job } = data;
  if (!match) return <Missing what="match" />;
  if (match.decisionStatus !== "accepted") {
    return (
      <main className="mx-auto max-w-6xl px-4 py-6 text-sm">
        <p>Transport is planned only after an offer is accepted.</p>
        <Link href={`/matches/view?id=${match.id}`} className="font-medium text-[#0c6b66] underline">
          Back to the match
        </Link>
      </main>
    );
  }
  return job ? <Tracker job={job} /> : <Planner match={match} donor={donor} />;
}

function recipientName(match: MatchRecord): string {
  return match.eligible.find((row) => row.recipientId === match.offeredRecipientId)?.recipientName ?? "Recipient";
}

function coldTone(hours: number, limit: number): "ok" | "soon" | "late" {
  if (hours > limit) return "late";
  if (hours > limit * 0.8) return "soon";
  return "ok";
}

// ---------- Planner ----------

function Planner({ match, donor }: { match: MatchRecord; donor: Donor | null }) {
  const donorPlace = donor ? hospitalPlace(donor.hospital) : null;
  const [originId, setOriginId] = useState(donorPlace?.id ?? "hkia");
  const [destinationId, setDestinationId] = useState(implantPlace().id);
  const [clickSets, setClickSets] = useState<"origin" | "destination">("origin");
  const origin = findPlace(originId);
  const destination = findPlace(destinationId) ?? implantPlace();
  const routeKey = `${originId}>${destination.id}`;
  const samePlace = originId === destination.id;
  const [result, setResult] = useState<{ key: string; plans: RoutePlan[] } | null>(null);
  const [selected, setSelected] = useState(0);
  const [saving, setSaving] = useState(false);
  const limit = coldLimitHours(match.organ, donor);
  const coldNow = donor?.coldIschaemicHours ?? 0;
  const organ = getOrgan(match.organ);

  useEffect(() => {
    if (!origin || samePlace) return;
    let active = true;
    planRoutes(origin, destination).then((plans) => {
      if (!active) return;
      setResult({ key: routeKey, plans });
      setSelected(0);
    });
    return () => {
      active = false;
    };
    // origin and destination follow routeKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  const local = useMemo(() => (samePlace && origin ? [localPlan(origin)] : null), [samePlace, origin]);
  const plans = local ?? (result?.key === routeKey ? result.plans : null);
  const places = useMemo(() => {
    const list: Place[] = origin ? [origin, destination] : [destination];
    const pads = new Set((plans ?? []).flatMap((plan) => plan.legs.filter((leg) => leg.kind === "air").flatMap((leg) => [leg.from, leg.to])));
    return list.concat(HELIPADS.filter((pad) => pads.has(pad.name)));
  }, [origin, destination, plans]);

  const dispatch = async () => {
    if (!plans || plans.length === 0 || !origin) return;
    setSaving(true);
    const now = new Date().toISOString();
    const plan = plans[selected];
    const job: TransportJob = {
      id: crypto.randomUUID(),
      matchId: match.id,
      organ: match.organ,
      donorName: match.donorName,
      recipientName: recipientName(match),
      originId: origin.id,
      originName: origin.name,
      destinationId: destination.id,
      destinationName: destination.name,
      plan,
      coldAtStartHours: coldNow,
      coldLimitHours: limit,
      status: "en_route",
      createdAt: now,
      dispatchedAt: now,
      deliveredAt: null,
      progressMin: 0,
      anchorAt: now,
      speed: 10,
    };
    await saveTransport(job);
  };

  const hospitals = allHospitals();
  const pickOnMap = (place: Place) => (clickSets === "origin" ? setOriginId(place.id) : setDestinationId(place.id));
  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <Link href="/logistics" className="text-sm text-[#0c6b66]">
        ← Logistics
      </Link>
      <PageIntro
        eyebrow={`Plan transport · ${organ.label}`}
        title={`${match.donorName} → ${recipientName(match)}`}
        text="Pick where the organ leaves from and the implant theatre it goes to, from the lists or by clicking a hospital on the map. Compare the routes, then dispatch."
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-2">
          <TransportMap
            plans={plans ?? []}
            selected={selected}
            places={places}
            backgroundPlaces={hospitals}
            onPick={pickOnMap}
            vehicles={[]}
            fitKey={`${routeKey}:${plans ? plans.length : 0}`}
          />
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#5c6f6d]">Clicking a hospital on the map sets the</span>
            {(["origin", "destination"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setClickSets(value)}
                className={`rounded border px-2 py-0.5 ${clickSets === value ? "border-[#0c6b66] bg-[#0c6b66] text-white" : "border-[#d5e0de] bg-white"}`}
              >
                {value}
              </button>
            ))}
          </div>
          <ClusterLegend />
        </div>
        <div className="space-y-3">
          <Panel title="Origin and destination">
            <label className="block text-sm">
              <span className="text-[#5c6f6d]">Organ leaves from</span>
              <select
                value={originId}
                onChange={(event) => setOriginId(event.target.value)}
                className="mt-1 w-full rounded border border-[#d5e0de] bg-white px-2 py-1.5"
              >
                <HospitalOptions hospitals={hospitals} markId={donorPlace?.id} mark="donor hospital" />
                <optgroup label="Airport and border crossings">
                  {ENTRY_POINTS.map((place) => (
                    <option key={place.id} value={place.id}>
                      {place.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            {origin?.note ? <p className="mt-2 text-xs text-[#5c6f6d]">{origin.note}</p> : null}
            <label className="mt-3 block text-sm">
              <span className="text-[#5c6f6d]">Implant theatre</span>
              <select
                value={destination.id}
                onChange={(event) => setDestinationId(event.target.value)}
                className="mt-1 w-full rounded border border-[#d5e0de] bg-white px-2 py-1.5"
              >
                <HospitalOptions hospitals={hospitals} markId={implantPlace().id} mark="PODS implant centre" />
              </select>
            </label>
            {destination.id !== implantPlace().id ? (
              <p className="mt-2 text-xs text-amber-800">
                PODS assumes heart, lung, and liver transplants happen at Queen Mary Hospital. Check that this hospital runs a transplant theatre.
              </p>
            ) : null}
            <p className="mt-2 text-xs text-[#5c6f6d]">
              Cold time already used: {coldNow} h of {limit} h allowed for a {organ.label.toLowerCase()}.
            </p>
          </Panel>
          <Panel title="Route options">
            {samePlace ? (
              <p className="text-sm text-[#5c6f6d]">
                Donor and implant theatre are in the same hospital. No vehicle is needed: the organ is carried to theatre in-house, allowing{" "}
                {formatMinutes(ASSUMPTIONS.handoverMin)} of cold time
                {plans ? `, so cold time at arrival is ${(coldNow + plans[0].minutes / 60).toFixed(1)} h of ${limit} h` : ""}.
              </p>
            ) : !plans ? (
              <p className="text-sm text-[#5c6f6d]">Calculating routes…</p>
            ) : (
              <div className="space-y-2">
                {plans.map((plan, index) => {
                  const arrival = coldNow + plan.minutes / 60;
                  const estimated = plan.legs.some((leg) => leg.source === "estimate");
                  return (
                    <button
                      key={plan.mode}
                      type="button"
                      onClick={() => setSelected(index)}
                      className={`w-full rounded border px-3 py-2 text-left text-sm ${
                        index === selected ? "border-[#0c6b66] bg-[#eef6f5]" : "border-[#d5e0de] bg-white"
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium">{modeLabel(plan.mode)}</span>
                        <span className="font-mono text-base font-semibold">{formatMinutes(plan.minutes)}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5c6f6d]">
                        <span>{plan.distanceKm} km</span>
                        {index === 0 ? <span className="rounded bg-[#0c6b66] px-1.5 py-px text-white">Fastest</span> : null}
                        <ClockBadge tone={coldTone(arrival, limit)}>
                          Cold at arrival {arrival.toFixed(1)} h
                        </ClockBadge>
                        {estimated ? <span className="text-amber-800">Road time estimated (OSRM unreachable)</span> : null}
                      </div>
                    </button>
                  );
                })}
                {plans.length === 1 ? (
                  <p className="text-xs text-[#5c6f6d]">No helicopter option: the nearest landing point is the same at both ends.</p>
                ) : null}
              </div>
            )}
          </Panel>
          <button
            type="button"
            disabled={!plans || plans.length === 0 || saving}
            onClick={dispatch}
            className="w-full rounded bg-[#0c6b66] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? "Saving…" : samePlace ? "Start in-hospital transfer" : "Dispatch on selected route"}
          </button>
        </div>
      </div>
      {plans && plans[selected] ? <LegTable plan={plans[selected]} /> : null}
      <Assumptions />
    </main>
  );
}

// ---------- Tracker ----------

const SPEEDS = [1, 10, 60];

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function Tracker({ job }: { job: TransportJob }) {
  const now = useNow(1000);
  const [cancelling, setCancelling] = useState(false);
  const minutes = simMinutes(job, now);
  const finished = hasArrived(job, now);
  const inHouse = needsReceipt(job);
  const waitingForReceipt = awaitingReceipt(job, now);
  const [receiver, setReceiver] = useState("");
  const position = positionAt(job.plan, minutes);
  const leg = job.plan.legs[position.legIndex];
  const cold = job.coldAtStartHours + minutes / 60;
  const coldAtArrival = job.coldAtStartHours + job.plan.minutes / 60;
  const remaining = Math.max(0, job.plan.minutes - minutes);
  const organ = getOrgan(job.organ);

  useEffect(() => {
    if (job.status === "en_route" && finished) {
      saveTransport({ ...job, status: "delivered", progressMin: job.plan.minutes, anchorAt: null, deliveredAt: new Date().toISOString() });
    }
  }, [job, finished]);

  const setSpeed = (speed: number) => {
    if (job.status !== "en_route") return;
    saveTransport({ ...job, progressMin: minutes, anchorAt: new Date().toISOString(), speed });
  };

  // The theatre team takes the organ: closes the job with the name of who received it.
  const confirmReceipt = () => {
    const name = receiver.trim();
    if (!name) return;
    saveTransport({
      ...job,
      status: "delivered",
      progressMin: Math.max(minutes, job.plan.minutes),
      anchorAt: null,
      deliveredAt: new Date().toISOString(),
      receivedBy: name,
    });
  };

  const replan = async () => {
    await deleteTransport(job.id);
    setCancelling(false);
  };

  const destination = (job.destinationId ? findPlace(job.destinationId) : null) ?? implantPlace();
  const origin = findPlace(job.originId);
  const pads = HELIPADS.filter((pad) => job.plan.legs.some((item) => item.kind === "air" && (item.from === pad.name || item.to === pad.name)));
  const places = [...(origin ? [origin] : []), destination, ...pads];
  const vehicle: MapVehicle = {
    id: job.id,
    at: position.at,
    label: `${organ.label} · ${leg.label}`,
    air: leg.kind === "air",
    travelled: position.travelled,
  };

  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <Link href="/logistics" className="text-sm text-[#0c6b66]">
        ← Logistics
      </Link>
      <PageIntro
        eyebrow={job.plan.mode === "local" ? `In-hospital transfer · ${organ.label}` : `Live transport · ${organ.label} · simulated`}
        title={`${job.donorName} → ${job.recipientName}`}
        text={`${job.originName} to ${job.destinationName}, ${modeLabel(job.plan.mode).toLowerCase()}.`}
        action={<TransportStatusPill status={job.status} />}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <TransportMap plans={[job.plan]} places={places} backgroundPlaces={allHospitals()} vehicles={[vehicle]} fitKey={job.id} />
        <div className="space-y-3">
          <Panel title="Now">
            <dl className="space-y-1.5 text-sm">
              <Stat
                label="Current leg"
                value={job.status === "delivered" ? "Arrived" : waitingForReceipt ? "At theatre, awaiting receipt" : leg.label}
              />
              <Stat label="Route covered" value={`${formatMinutes(minutes)} of ${formatMinutes(job.plan.minutes)}`} />
              <Stat label="Time to theatre" value={job.status === "delivered" ? "0 min" : formatMinutes(remaining)} strong />
              <Stat
                label="Cold time"
                value={
                  <ClockBadge tone={coldTone(cold, job.coldLimitHours)}>
                    {cold.toFixed(2)} h of {job.coldLimitHours} h
                  </ClockBadge>
                }
              />
              <Stat label="Cold at arrival" value={`${coldAtArrival.toFixed(2)} h`} />
              {job.dispatchedAt ? <Stat label="Dispatched" value={formatWhen(job.dispatchedAt)} /> : null}
              {job.deliveredAt ? <Stat label="Delivered" value={formatWhen(job.deliveredAt)} /> : null}
              {job.receivedBy ? <Stat label="Received by" value={job.receivedBy} /> : null}
            </dl>
            <div className="mt-3 h-1.5 overflow-hidden rounded bg-[#eef3f2]">
              <div className="h-full bg-[#0c6b66]" style={{ width: `${(minutes / job.plan.minutes) * 100}%` }} />
            </div>
          </Panel>
          {job.status === "en_route" ? (
            <Panel title="Simulation speed">
              <div className="flex gap-1">
                {SPEEDS.map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => setSpeed(speed)}
                    className={`flex-1 rounded border px-2 py-1 text-sm ${
                      job.speed === speed ? "border-[#0c6b66] bg-[#0c6b66] text-white" : "border-[#d5e0de] bg-white"
                    }`}
                  >
                    {speed === 1 ? "Real time" : `${speed}×`}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-[#5c6f6d]">No GPS is connected. The vehicle moves along the planned route on this clock.</p>
            </Panel>
          ) : null}
          {inHouse && job.status === "en_route" ? (
            <Panel title="Theatre receipt">
              <p className="text-xs text-[#5c6f6d]">
                {waitingForReceipt
                  ? "The organ box is at the theatre. The receiving member of the theatre team confirms it is intact and labelled correctly."
                  : "The organ box is being carried to theatre. The receiving member of the theatre team confirms receipt on arrival."}
              </p>
              <label className="mt-2 block text-sm">
                <span className="text-[#5c6f6d]">Received by</span>
                <input
                  value={receiver}
                  onChange={(event) => setReceiver(event.target.value)}
                  placeholder="Name and role, e.g. Dr Chan, transplant surgeon"
                  className="mt-1 w-full rounded border border-[#d5e0de] bg-white px-2 py-1.5"
                />
              </label>
              <button
                type="button"
                disabled={!receiver.trim()}
                onClick={confirmReceipt}
                className="mt-2 w-full rounded bg-emerald-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                Confirm organ received
              </button>
            </Panel>
          ) : null}
          <div className="flex flex-wrap gap-2 text-sm">
            {job.status === "en_route" && !inHouse ? (
              <button
                type="button"
                onClick={() =>
                  saveTransport({ ...job, status: "delivered", progressMin: job.plan.minutes, anchorAt: null, deliveredAt: new Date().toISOString() })
                }
                className="rounded bg-emerald-700 px-3 py-2 font-medium text-white"
              >
                Mark delivered
              </button>
            ) : null}
            <button type="button" onClick={() => setCancelling(true)} className="rounded border border-[#d5e0de] bg-white px-3 py-2">
              Cancel and re-plan
            </button>
            <Link href={`/offers/view?id=${job.matchId}`} className="rounded border border-[#d5e0de] bg-white px-3 py-2">
              Offer notice
            </Link>
            {job.status === "delivered" ? (
              <Link href={`/theatre/view?match=${job.matchId}`} className="rounded bg-[#0c6b66] px-3 py-2 font-medium text-white">
                Operative report
              </Link>
            ) : null}
          </div>
        </div>
      </div>
      <ShipmentTimeline job={job} minutes={minutes} at={position.at} air={leg.kind === "air"} nowMs={now} />
      <LegTable plan={job.plan} current={job.status === "delivered" ? job.plan.legs.length : position.legIndex} />
      <Assumptions />
      <Modal open={cancelling} title="Cancel this transport?" onClose={() => setCancelling(false)}>
        <div className="space-y-3 text-sm">
          <p>The transport record and its progress are removed, and you can plan a new route.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCancelling(false)} className="rounded border border-[#d5e0de] px-3 py-2">
              Keep it
            </button>
            <button type="button" onClick={replan} className="rounded bg-red-700 px-3 py-2 font-medium text-white">
              Cancel transport
            </button>
          </div>
        </div>
      </Modal>
    </main>
  );
}

function HospitalOptions({ hospitals, markId, mark }: { hospitals: Place[]; markId?: string; mark: string }) {
  return (
    <>
      {(Object.keys(CLUSTER_COLOURS) as (keyof typeof CLUSTER_COLOURS)[]).map((cluster) => (
        <optgroup key={cluster} label={cluster}>
          {hospitals
            .filter((place) => place.cluster === cluster)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((place) => (
              <option key={place.id} value={place.id}>
                {place.name}
                {place.sector === "private" ? " (private)" : ""}
                {place.id === markId ? ` (${mark})` : ""}
              </option>
            ))}
        </optgroup>
      ))}
    </>
  );
}

function Stat({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-2">
      <dt className="text-[#5c6f6d]">{label}</dt>
      <dd className={strong ? "font-semibold" : ""}>{value}</dd>
    </div>
  );
}

function LegTable({ plan, current }: { plan: RoutePlan; current?: number }) {
  return (
    <Panel title="Legs">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-[#5c6f6d]">
            <tr>
              <th className="py-1.5 pr-3 font-medium">Step</th>
              <th className="py-1.5 pr-3 font-medium">From</th>
              <th className="py-1.5 pr-3 font-medium">To</th>
              <th className="py-1.5 pr-3 text-right font-medium">Distance</th>
              <th className="py-1.5 pr-3 text-right font-medium">Time</th>
              <th className="py-1.5 font-medium">Source</th>
            </tr>
          </thead>
          <tbody>
            {plan.legs.map((leg, index) => (
              <tr
                key={index}
                className={`border-t border-[#d5e0de] ${current === index ? "bg-[#eef6f5] font-medium" : ""} ${
                  current !== undefined && index < current ? "text-[#8a9a98]" : ""
                }`}
              >
                <td className="py-2 pr-3">{leg.label}</td>
                <td className="py-2 pr-3">{leg.from}</td>
                <td className="py-2 pr-3">{leg.kind === "handover" ? "" : leg.to}</td>
                <td className="py-2 pr-3 text-right">{leg.distanceKm ? `${leg.distanceKm} km` : ""}</td>
                <td className="py-2 pr-3 text-right">{formatMinutes(leg.minutes)}</td>
                <td className="py-2 text-xs text-[#5c6f6d]">
                  {leg.source === "osrm" ? "OSRM road route" : leg.source === "estimate" ? "Straight-line estimate" : "PODS assumption"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function Assumptions() {
  return (
    <p className="text-xs text-[#5c6f6d]">
      PODS assumptions: road times are OSRM car times × {ASSUMPTIONS.blueLightFactor} for blue lights, with no live traffic. When OSRM
      cannot be reached, road distance is the straight line × {ASSUMPTIONS.fallbackDetour} at {ASSUMPTIONS.fallbackKmh} km/h. Helicopter
      legs fly straight at {ASSUMPTIONS.helicopterKmh} km/h plus {ASSUMPTIONS.helicopterOverheadMin} min for start-up and landing, with{" "}
      {ASSUMPTIONS.handoverMin} min per vehicle handover. Landing points and hospital positions are approximate and not agreed with the GFS.
      Tracking is simulated.
    </p>
  );
}

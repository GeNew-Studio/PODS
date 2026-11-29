"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, Suspense, useEffect, useState } from "react";
import { ClockBadge, PageIntro, Panel, PathwayBadge, PrivateBadge } from "@/components/ui";
import { RESPONSE_MINUTES, bloodLabel, pathwayOf } from "@/lib/constants";
import { useData } from "@/lib/client";
import { listDonors, listMatches } from "@/lib/db";
import { PRIVATE_HOSPITAL_NOTE, isPrivateHospital } from "@/lib/hospitals";
import { getOrgan } from "@/lib/organs/registry";
import type { Donor, MatchRecord } from "@/lib/types";

// Where a donor stands in the offer process, from its latest match. Donors with an offer
// out (on the response clock) or accepted drop below the ones that still need action.
type OfferState = { rank: 0 | 1 | 2; match: MatchRecord | null };

function offerState(donor: Donor, matches: MatchRecord[]): OfferState {
  const latest = matches.find((match) => match.donorId === donor.id) ?? null;
  if (latest?.decisionStatus === "accepted") return { rank: 2, match: latest };
  if (latest?.decisionStatus === "offered") return { rank: 1, match: latest };
  return { rank: 0, match: latest };
}

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export default function DonorsPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading donors…</p>}>
      <DonorList />
    </Suspense>
  );
}

function DonorList() {
  const sector = useSearchParams().get("sector");
  const data = useData("donors", () => Promise.all([listDonors(), listMatches()]));
  const now = useNow(1000);
  if (!data) return <p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading donors…</p>;
  const [donors, matches] = data;
  const privateCount = donors.filter((donor) => isPrivateHospital(donor.hospital)).length;
  const shown = donors.filter((donor) => {
    if (sector === "private") return isPrivateHospital(donor.hospital);
    if (sector === "public") return !isPrivateHospital(donor.hospital);
    return true;
  })
    .map((donor) => ({ donor, state: offerState(donor, matches) }))
    // Stable sort keeps the usual order inside each group.
    .sort((a, b) => a.state.rank - b.state.rank);
  const firstOffered = shown.findIndex((row) => row.state.rank > 0);
  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <PageIntro
        title="Donors"
        text="Each donor organ is a separate case. Donor hospitals are Hospital Authority public hospitals unless marked Private. Open a donor to run a match."
        action={
          <Link href="/donors/new" className="rounded bg-[#0c6b66] px-3 py-2 text-sm font-medium text-white">
            Add donor
          </Link>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <Filter href="/donors" label={`All (${donors.length})`} active={!sector} />
        <Filter href="/donors?sector=public" label={`Public (${donors.length - privateCount})`} active={sector === "public"} />
        <Filter href="/donors?sector=private" label={`Private (${privateCount})`} active={sector === "private"} />
      </div>
      {privateCount > 0 ? (
        <p className="mb-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span className="font-semibold">
            {privateCount} private hospital {privateCount === 1 ? "referral" : "referrals"}.
          </span>{" "}
          {PRIVATE_HOSPITAL_NOTE}
        </p>
      ) : null}
      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-[#5c6f6d]">
              <tr>
                <th className="py-2 pr-3 font-medium">Name</th>
                <th className="py-2 pr-3 font-medium">Donor hospital</th>
                <th className="py-2 pr-3 font-medium">Organ</th>
                <th className="py-2 pr-3 font-medium">Blood</th>
                <th className="py-2 pr-3 font-medium">Pathway</th>
                <th className="py-2 pr-3 font-medium">Cold time</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ donor, state }, index) => {
                const organModule = getOrgan(donor.organ);
                const isPrivate = isPrivateHospital(donor.hospital);
                return (
                  <Fragment key={donor.id}>
                  {index === firstOffered ? (
                    <tr>
                      <td colSpan={7} className="border-t-2 border-[#d5e0de] pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-[#5c6f6d]">
                        Offer sent or accepted
                      </td>
                    </tr>
                  ) : null}
                  <tr
                    className={`border-t border-[#d5e0de] ${isPrivate ? "bg-amber-50/70 shadow-[inset_3px_0_0_#f59e0b]" : ""} ${state.rank ? "text-[#5c6f6d]" : ""}`}
                  >
                    <td className="py-2 pl-2 pr-3">
                      <Link href={`/donors/view?id=${donor.id}`} className="font-medium text-[#0c6b66]">
                        {donor.name}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">
                      {donor.hospital}
                      {isPrivate ? <PrivateBadge /> : null}
                      <span className="block text-xs text-[#5c6f6d]">{donor.cluster}</span>
                    </td>
                    <td className="py-2 pr-3">{organModule.label}</td>
                    <td className="py-2 pr-3">{bloodLabel(donor)}</td>
                    <td className="py-2 pr-3">
                      <PathwayBadge pathway={pathwayOf(donor)} />
                    </td>
                    <td className="py-2 pr-3">
                      <ClockBadge tone={organModule.clock(donor.coldIschaemicHours)}>{donor.coldIschaemicHours} h</ClockBadge>
                    </td>
                    <td className="py-2">
                      <OfferCell state={state} now={now} />
                    </td>
                  </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </main>
  );
}

function OfferCell({ state, now }: { state: OfferState; now: number }) {
  const match = state.match;
  if (state.rank === 1 && match) {
    const deadline = new Date(match.offeredAt ?? match.createdAt).getTime() + RESPONSE_MINUTES * 60000;
    const left = Math.max(0, deadline - now);
    const minutes = Math.floor(left / 60000);
    const seconds = Math.floor((left % 60000) / 1000);
    return (
      <Link href={`/offers/view?id=${match.id}`} className="block">
        <span className="font-medium text-[#0c6b66] underline">Offer sent</span>
        <span className={`block font-mono text-xs ${left ? "text-[#143331]" : "font-semibold text-red-800"}`}>
          {left ? `${minutes}:${String(seconds).padStart(2, "0")} left to respond` : "Response time passed"}
        </span>
      </Link>
    );
  }
  if (state.rank === 2 && match) {
    return (
      <Link href={`/offers/view?id=${match.id}`} className="font-medium text-emerald-800 underline">
        Accepted
      </Link>
    );
  }
  return <span>{match ? (match.decisionStatus === "declined" ? "Declined, re-offer" : "Matched, not offered") : "Awaiting match"}</span>;
}

function Filter({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link href={href} className={`rounded px-3 py-1 ${active ? "bg-[#0c6b66] text-white" : "bg-white text-[#143331]"}`}>
      {label}
    </Link>
  );
}

import { countState, type CountRow, type MaterialRow } from "@/lib/clinical";

// Two small bar charts for the operative report: each counted item's final count against the
// expected total (baseline plus items added), and materials used by category.

const STATE_STYLE = {
  correct: { bar: "#2f8f46", icon: "✓", label: "Correct" },
  discrepancy: { bar: "#c0262d", icon: "!", label: "Discrepancy" },
  pending: { bar: "#9fb3b0", icon: "…", label: "Pending" },
} as const;

export function CountChart({ rows }: { rows: CountRow[] }) {
  return (
    <figure>
      <figcaption className="mb-2 text-xs text-[#5c6f6d]">
        Share of each expected total (baseline + added) accounted for at the final count. A full bar is a correct count; red is a discrepancy.
      </figcaption>
      <ul className="space-y-1.5">
        {rows.map((row) => {
          const expected = row.initial + row.added;
          const state = countState(row);
          const style = STATE_STYLE[state];
          const share = row.final === null ? 0 : expected === 0 ? 1 : Math.min(1, row.final / expected);
          return (
            <li
              key={row.key}
              className="grid grid-cols-[minmax(8rem,14rem)_1fr_7rem] items-center gap-2 text-xs"
              title={`${row.item}: baseline ${row.initial}, added ${row.added}, closing ${row.closing ?? "not done"}, final ${row.final ?? "not done"}`}
            >
              <span className="truncate text-[#143331]">{row.item}</span>
              <span className="relative h-4">
                <span className="absolute inset-0 rounded-r border border-[#c9d6d4]" />
                <span className="absolute inset-y-[3px] left-[3px] rounded-r" style={{ width: `calc((100% - 6px) * ${share})`, background: style.bar }} />
              </span>
              <span className="whitespace-nowrap text-[#3d524f]">
                {row.final ?? "–"} / {expected} · {style.icon} {style.label}
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

export function MaterialsChart({ rows }: { rows: MaterialRow[] }) {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.category, (totals.get(row.category) ?? 0) + row.qty);
  const entries = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...entries.map(([, value]) => value));
  if (!entries.length) return <p className="text-sm text-[#5c6f6d]">No materials recorded.</p>;
  return (
    <figure>
      <figcaption className="mb-2 text-xs text-[#5c6f6d]">Items used by category (count of packets, units, or devices).</figcaption>
      <ul className="space-y-1.5">
        {entries.map(([category, value]) => (
          <li key={category} className="grid grid-cols-[minmax(8rem,14rem)_1fr_3rem] items-center gap-2 text-xs" title={`${category}: ${value}`}>
            <span className="truncate text-[#143331]">{category}</span>
            <span className="relative h-4">
              <span className="absolute inset-y-[3px] left-0 rounded-r bg-[#0c6b66]" style={{ width: `${(value / max) * 100}%` }} />
            </span>
            <span className="text-right text-[#3d524f]">{value}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

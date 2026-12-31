import type { Metadata } from "next";
import Link from "next/link";
import { type ClipStats, loadClipStats } from "@/lib/clip-stats";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Clip stats · CreatorReels" };

// Without this, `next build` would freeze the numbers.
export const dynamic = "force-dynamic";

export default function StatsPage() {
  const stats = loadClipStats(getDb());
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="flex flex-col gap-1">
        <Link
          href="/creators"
          className="-ml-2 flex h-11 items-center gap-1 self-start rounded-xl px-2 text-sm font-medium text-neutral-300 focus-visible:outline-2 focus-visible:outline-white active:bg-neutral-800"
        >
          <span aria-hidden="true">←</span> Creators
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">Clip stats</h1>
        <p className="text-neutral-400">How well each way of choosing clips works.</p>
      </header>
      {stats.length === 0 ? (
        <p className="py-8 text-center text-neutral-400">
          No clip feedback yet. Watch some clips in your feed first.
        </p>
      ) : (
        <>
          <StatsTable stats={stats} />
          <p className="text-sm text-neutral-400">
            The rates compare how often something happened with how often a clip was shown. The mean
            watch fraction is how much of a clip was played, with replays left out.
          </p>
        </>
      )}
    </main>
  );
}

function StatsTable({ stats }: { stats: ClipStats[] }) {
  return (
    <table className="w-full text-right text-[0.8125rem] tabular-nums sm:text-sm">
      <thead className="align-bottom text-[0.6875rem] leading-tight text-neutral-400 sm:text-sm">
        <tr className="border-b border-neutral-700 *:pb-2 *:pl-1 *:font-medium *:first:pl-0">
          <th scope="col" className="text-left">
            Strategy
          </th>
          <th scope="col">Version</th>
          <th scope="col">Completion rate</th>
          <th scope="col">Mean watch fraction</th>
          <th scope="col">Fast-skip rate</th>
          <th scope="col">Open-full rate</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-neutral-800">
        {stats.map((row) => (
          <tr key={`${row.strategy} ${row.version}`} className="*:py-3 *:pl-1 *:first:pl-0">
            <th scope="row" className="text-left font-semibold">
              {row.strategy}
            </th>
            <td>{row.version}</td>
            <td>{formatPercent(row.completionRate)}</td>
            <td>{formatPercent(row.meanWatchFraction)}</td>
            <td>{formatPercent(row.fastSkipRate)}</td>
            <td>{formatPercent(row.openFullRate)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const formatPercent = (share: number | null): string =>
  share === null ? "–" : `${Math.round(share * 100)}%`;

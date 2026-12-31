import type { Metadata } from "next";
import Link from "next/link";
import { AddCreatorForm } from "@/components/AddCreatorForm";
import { Avatar } from "@/components/Avatar";
import { CreatorCard } from "@/components/CreatorCard";
import { type Creator, listCreators } from "@/lib/creators";
import { getDb } from "@/lib/db";
import { listPastedVideos } from "@/lib/pasted-videos";
import { isLimitedMode } from "@/lib/sources/rss";

export const metadata: Metadata = { title: "Creators · CreatorReels" };

// Without this, `next build` would freeze the list.
export const dynamic = "force-dynamic";

export default function CreatorsPage() {
  const creators = listCreators(getDb());
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="flex flex-col gap-1">
        <nav className="-mx-2 flex justify-between text-sm font-medium text-neutral-300">
          <Link
            href="/"
            className="flex h-11 items-center gap-1 rounded-xl px-2 focus-visible:outline-2 focus-visible:outline-white active:bg-neutral-800"
          >
            <span aria-hidden="true">←</span> Feed
          </Link>
          <Link
            href="/stats"
            className="flex h-11 items-center rounded-xl px-2 focus-visible:outline-2 focus-visible:outline-white active:bg-neutral-800"
          >
            Clip stats
          </Link>
        </nav>
        <div className="flex items-center justify-between gap-3">
          {/* Gets the focus when the last creator is removed. */}
          <h1 tabIndex={-1} className="text-3xl font-bold tracking-tight outline-none">
            Creators
          </h1>
          {isLimitedMode() && (
            <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-300">
              Limited mode
            </span>
          )}
        </div>
        <p className="text-neutral-400">Your feed shows only these creators.</p>
        {isLimitedMode() && (
          <p className="text-sm text-neutral-400">
            Without a YouTube API key you get each creator&apos;s latest 15 videos, played whole.
          </p>
        )}
      </header>
      <AddCreatorForm />
      {creators.length === 0 ? (
        <p className="py-8 text-center text-neutral-400">Nobody here yet. Add your first creator above.</p>
      ) : (
        // Safari doesn't treat an unstyled list as a list unless it has the role.
        <ul role="list" aria-label="Creators" className="flex flex-col divide-y divide-neutral-800">
          {creators.map((creator) => (
            <CreatorRow key={creator.id} creator={creator} />
          ))}
        </ul>
      )}
    </main>
  );
}

function CreatorRow({ creator }: { creator: Creator }) {
  const { id, name, avatarUrl, muted, feedMix, lastSyncAt, lastError } = creator;
  return (
    <CreatorCard id={id} muted={muted} feedMix={feedMix} pastedVideos={listPastedVideos(getDb(), id)}>
      <div className="flex items-center gap-4">
        <Avatar name={name} url={avatarUrl} size={48} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{name}</p>
          {lastSyncAt === null && <p className="text-sm text-neutral-400">Not synced yet</p>}
          {lastError !== null && (
            <p className="text-sm break-words text-amber-400">Sync failed: {lastError}</p>
          )}
        </div>
      </div>
    </CreatorCard>
  );
}

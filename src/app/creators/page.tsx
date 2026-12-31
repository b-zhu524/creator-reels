import type { Metadata } from "next";
import Image from "next/image";
import { AddCreatorForm } from "@/components/AddCreatorForm";
import { CreatorCard } from "@/components/CreatorCard";
import { type Creator, listCreators } from "@/lib/creators";
import { getDb } from "@/lib/db";
import { isLimitedMode } from "@/lib/sources/rss";

export const metadata: Metadata = { title: "Creators · CreatorReels" };

// Without this, `next build` would freeze the list.
export const dynamic = "force-dynamic";

export default function CreatorsPage() {
  const creators = listCreators(getDb());
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-3xl font-bold tracking-tight">Creators</h1>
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
    <CreatorCard id={id} muted={muted} feedMix={feedMix}>
      <div className="flex items-center gap-4">
        <Avatar name={name} url={avatarUrl} />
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

/** The name is always next to it, so screen readers skip it. */
function Avatar({ name, url }: { name: string; url: string | null }) {
  const shape = "size-12 shrink-0 rounded-full bg-neutral-800";
  if (url) return <Image unoptimized src={url} alt="" width={48} height={48} className={`${shape} object-cover`} />;
  const initial = [...name.replace(/^@/, "")][0]?.toUpperCase();
  return (
    <span aria-hidden="true" className={`${shape} flex items-center justify-center text-lg font-semibold`}>
      {initial}
    </span>
  );
}

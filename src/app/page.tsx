import Link from "next/link";
import { Feed } from "@/components/Feed";
import { listCreators } from "@/lib/creators";
import { getDb } from "@/lib/db";
import { loadFeed } from "@/lib/feed-query";

// Without this, `next build` would freeze the feed.
export const dynamic = "force-dynamic";

export default function HomePage() {
  const db = getDb();
  const creators = listCreators(db);
  if (creators.length === 0) return <NoCreators />;
  const firstPage = loadFeed(db, { cursor: null, creatorId: null, hideWatched: false });
  // The feed never shows muted creators.
  const shown = creators.filter(({ muted }) => !muted).map(({ id, name }) => ({ id, name }));
  return (
    <main className="relative">
      <h1 className="sr-only">CreatorReels</h1>
      <Link
        href="/creators"
        className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-10 flex h-11 items-center rounded-full bg-black/60 px-4 text-sm font-semibold backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-white active:bg-black/80"
      >
        Creators
      </Link>
      <Feed firstPage={firstPage} creators={shown} />
    </main>
  );
}

function NoCreators() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 px-6 text-center">
      <h1 className="text-3xl font-bold tracking-tight">No creators yet</h1>
      <p className="text-neutral-400">Your feed shows short videos from only the creators you pick.</p>
      <Link
        href="/creators"
        className="mt-4 flex h-11 items-center rounded-full bg-white px-6 font-semibold text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:bg-neutral-300"
      >
        Add creators
      </Link>
    </main>
  );
}

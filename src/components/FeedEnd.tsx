import type { FeedEndState } from "@/components/useFeedPages";

const CAUGHT_UP = "You're all caught up";

const TEXTS: Record<FeedEndState, { title: string; hint?: string }> = {
  loading: { title: "Loading videos…" },
  failed: { title: "Couldn't load videos", hint: "Check your connection and try again." },
  "caught-up": {
    title: CAUGHT_UP,
    hint: "New videos from your creators show up here after the next sync.",
  },
  "all-muted": {
    title: CAUGHT_UP,
    hint: "All your creators are muted. Unmute one under “Creators” to see their videos.",
  },
  "never-synced": {
    title: CAUGHT_UP,
    hint: "Nothing has been synced yet. Run “pnpm sync” to fetch your creators' videos.",
  },
};

type Props = {
  state: FeedEndState;
  /** Whether this is on screen. Otherwise its button can't be used. */
  isCurrent: boolean;
  onRetry: () => void;
};

/** The screen after the last loaded item. It is the only one until the first items are there. */
export function FeedEnd({ state, isCurrent, onRetry }: Props) {
  const { title, hint } = TEXTS[state];
  return (
    <section
      inert={!isCurrent}
      tabIndex={-1}
      className="flex h-dvh w-full snap-start snap-always flex-col items-center justify-center gap-2 px-8 text-center outline-none"
    >
      <div role="status" className="flex flex-col gap-2">
        <p className="text-2xl font-bold tracking-tight">{title}</p>
        {hint && <p className="text-neutral-400">{hint}</p>}
      </div>
      {state === "failed" && (
        <button
          type="button"
          onClick={({ currentTarget }) => {
            // The button goes away while loading. From here, Tab finds it again if that fails.
            currentTarget.closest("section")?.focus();
            onRetry();
          }}
          className="mt-4 flex h-11 items-center rounded-full bg-white px-6 font-semibold text-black outline-offset-2 focus-visible:outline-2 focus-visible:outline-white active:bg-neutral-300"
        >
          Try again
        </button>
      )}
    </section>
  );
}

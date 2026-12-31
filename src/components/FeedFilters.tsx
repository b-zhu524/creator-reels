import type { Creator } from "@/lib/creators";
import type { FeedFilter } from "@/lib/feed-query";

/** A creator the feed can be limited to. */
export type FilterCreator = Pick<Creator, "id" | "name">;

type Props = {
  creators: FilterCreator[];
  filter: FeedFilter;
  /** Also called when the chosen creator is tapped again, which starts their feed over. */
  onChange: (filter: FeedFilter) => void;
};

/** Chooses what the feed shows. It floats over the video, below and between the buttons at the top. */
export function FeedFilters({ creators, filter, onChange }: Props) {
  const choices = [{ id: null, name: "All" }, ...creators];
  return (
    <>
      <label className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-16 z-10 flex h-11 touch-manipulation items-center gap-2 rounded-full bg-black/60 pr-2 pl-4 text-sm font-semibold backdrop-blur-sm has-focus-visible:outline-2 has-focus-visible:outline-white active:bg-black/80 max-[344px]:gap-1.5 max-[344px]:pl-3 max-[344px]:text-xs">
        Hide watched
        <input
          type="checkbox"
          role="switch"
          // Otherwise Firefox shows the choice from before a reload.
          autoComplete="off"
          checked={filter.hideWatched}
          onChange={({ target }) => onChange({ ...filter, hideWatched: target.checked })}
          className="relative h-6 w-10 shrink-0 appearance-none rounded-full bg-neutral-600 outline-none transition-colors before:absolute before:top-1 before:left-1 before:size-4 before:rounded-full before:bg-white before:transition-transform checked:bg-green-600 checked:before:translate-x-4"
        />
      </label>
      <div
        role="group"
        aria-label="Filter by creator"
        className="absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.25rem)] z-10 flex gap-2 overflow-x-auto overscroll-x-contain px-3 py-1 [scrollbar-width:none]"
      >
        {choices.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === filter.creatorId}
            onClick={() => onChange({ ...filter, creatorId: id })}
            onFocus={({ currentTarget }) => {
              // Browsers leave a chip that is partly visible where it is. Only for the keyboard, so that
              // the chip doesn't move away from under a mouse that is about to click it.
              if (!currentTarget.matches(":focus-visible")) return;
              currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
            className="h-11 max-w-60 scroll-mx-3 shrink-0 touch-manipulation truncate rounded-full bg-black/60 px-4 text-sm font-semibold outline-offset-2 backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-white active:bg-black/80 aria-pressed:bg-white aria-pressed:text-black"
          >
            {name}
          </button>
        ))}
      </div>
    </>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FeedEnd } from "@/components/FeedEnd";
import { FeedFilters, type FilterCreator } from "@/components/FeedFilters";
import { SoundButton, SoundContext, useSound } from "@/components/Sound";
import { useClipViewing } from "@/components/useClipViewing";
import { useFeedPages } from "@/components/useFeedPages";
import { useFeedSteps } from "@/components/useFeedSteps";
import { usePageVisible } from "@/components/usePageVisible";
import { usePauseKey } from "@/components/usePauseKey";
import { useWatched } from "@/components/useWatched";
import { VideoCard } from "@/components/VideoCard";
import { itemKey, sharesPlayer } from "@/lib/feed-item";
import type { FeedFilter, FeedResponse } from "@/lib/feed-query";
import { hasPlayer } from "@/lib/original";

type FeedProps = {
  /** The first items without any filter. */
  firstPage: FeedResponse;
  /** The creators to filter by. */
  creators: FilterCreator[];
};

/** The feed with its filters and the sound button. */
export function Feed({ firstPage, creators }: FeedProps) {
  /** `round` counts how often a filter was used. Each time, the feed starts over. */
  const [{ filter, round }, setView] = useState<{ filter: FeedFilter; round: number }>({
    filter: { creatorId: null, hideWatched: false },
    round: 0,
  });
  const { isOn: hasSound, toggle: toggleSound, restore: restoreSound } = useSound();

  const changeFilter = (changed: FeedFilter) => {
    setView({ filter: changed, round: round + 1 });
    restoreSound();
  };

  return (
    <SoundContext value={hasSound}>
      <SoundButton isOn={hasSound} onToggle={toggleSound} />
      <FeedFilters creators={creators} filter={filter} onChange={changeFilter} />
      <FeedItems
        key={round}
        firstPage={round === 0 ? firstPage : null}
        filter={filter}
        onMove={restoreSound}
      />
    </SoundContext>
  );
}

type FeedItemsProps = {
  /** Null to load it here. */
  firstPage: FeedResponse | null;
  filter: FeedFilter;
  /** Called when another item comes on screen. It should stay the same function. */
  onMove: () => void;
};

/** One full-screen item at a time, starting from the first. */
function FeedItems({ firstPage, filter, onMove }: FeedItemsProps) {
  const scroller = useRef<HTMLDivElement>(null);
  /**
   * The item on screen, and whether the user paused it or the browser didn't let it play.
   * The screen after the last item counts as one.
   */
  const [current, setCurrent] = useState({ index: 0, isPaused: false });
  const isPageVisible = usePageVisible();
  const { items, end, loadMore } = useFeedPages(firstPage, filter, current.index, isPageVisible);
  /** The same index, for the observer. */
  const lastIndex = useRef(0);
  const togglePause = useCallback(
    // An Instagram video can't be paused, nor can the screen after the last item, where an item that loads
    // later has to play.
    () =>
      setCurrent(({ index, isPaused }) => {
        const item = items[index];
        return { index, isPaused: item !== undefined && hasPlayer(item) && !isPaused };
      }),
    [items],
  );
  /** Shows the play icon, so that the next tap starts the video. */
  const pause = useCallback(() => setCurrent(({ index }) => ({ index, isPaused: true })), []);
  useFeedSteps(scroller);
  usePauseKey(togglePause);
  useWatched(items[current.index]);
  const { addProgress, addFeedback, setFailed } = useClipViewing(items[current.index], isPageVisible);

  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const cards = [...root.children];
    // The current item is the one that covers the middle of the screen.
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.findLast(({ isIntersecting }) => isIntersecting);
        if (!entry) return;
        const index = cards.indexOf(entry.target);
        if (index === lastIndex.current) return;
        lastIndex.current = index;
        // Another item plays, even if the last one was paused.
        setCurrent({ index, isPaused: false });
        onMove();
      },
      { root, rootMargin: "-50% 0px" },
    );
    for (const card of cards) observer.observe(card);
    return () => observer.disconnect();
  }, [items, onMove]);

  return (
    <div
      ref={scroller}
      className="h-dvh snap-y snap-mandatory overflow-y-scroll overscroll-contain [scrollbar-width:none]"
    >
      {items.map((item, index) => (
        <VideoCard
          key={itemKey(item)}
          item={item}
          isCurrent={index === current.index}
          isNear={Math.abs(index - current.index) <= 1}
          sharesPlayer={sharesPlayer(item, items[current.index])}
          isPaused={index === current.index && current.isPaused}
          isPageVisible={isPageVisible}
          onTap={togglePause}
          onBlocked={pause}
          onProgress={addProgress}
          onFeedback={addFeedback}
          onClipFailed={setFailed}
        />
      ))}
      {/* A new one for each page. The browser would keep the old one on screen and so skip the new items. */}
      <FeedEnd
        key={items.length}
        state={end}
        isCurrent={current.index === items.length}
        onRetry={loadMore}
      />
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FeedEnd } from "@/components/FeedEnd";
import { SoundButton, SoundContext, useSound } from "@/components/Sound";
import { useFeedPages } from "@/components/useFeedPages";
import { useFeedSteps } from "@/components/useFeedSteps";
import { usePauseKey } from "@/components/usePauseKey";
import { useWatched } from "@/components/useWatched";
import { VideoCard } from "@/components/VideoCard";
import { itemKey } from "@/lib/feed-item";
import type { FeedResponse } from "@/lib/feed-query";

/** The feed, one full-screen item at a time. */
export function Feed({ firstPage }: { firstPage: FeedResponse }) {
  const scroller = useRef<HTMLDivElement>(null);
  /** The item on screen, and whether the user paused it. The screen after the last item counts as one. */
  const [current, setCurrent] = useState({ index: 0, isPaused: false });
  const { items, end, loadMore } = useFeedPages(firstPage, current.index);
  /** The same index, for the observer. */
  const lastIndex = useRef(0);
  const togglePause = useCallback(
    // The screen after the last item has nothing to pause. An item that loads there later has to play.
    () =>
      setCurrent(({ index, isPaused }) => ({ index, isPaused: index < items.length && !isPaused })),
    [items.length],
  );
  const { isOn: hasSound, toggle: toggleSound, restore: restoreSound } = useSound();
  useFeedSteps(scroller);
  usePauseKey(togglePause);
  useWatched(items[current.index]);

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
        restoreSound();
      },
      { root, rootMargin: "-50% 0px" },
    );
    for (const card of cards) observer.observe(card);
    return () => observer.disconnect();
  }, [items, restoreSound]);

  return (
    <SoundContext value={hasSound}>
      <SoundButton isOn={hasSound} onToggle={toggleSound} />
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
            isPaused={index === current.index && current.isPaused}
            onTap={togglePause}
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
    </SoundContext>
  );
}

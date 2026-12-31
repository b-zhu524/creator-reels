"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFeedSteps } from "@/components/useFeedSteps";
import { usePauseKey } from "@/components/usePauseKey";
import { VideoCard } from "@/components/VideoCard";
import { type FeedItem, itemKey } from "@/lib/feed-item";

/** The feed, one full-screen item at a time. */
export function Feed({ items }: { items: FeedItem[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  /** The item on screen, and whether the user paused it. */
  const [current, setCurrent] = useState({ index: 0, isPaused: false });
  const togglePause = useCallback(
    () => setCurrent(({ index, isPaused }) => ({ index, isPaused: !isPaused })),
    [],
  );
  useFeedSteps(scroller);
  usePauseKey(togglePause);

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
        // Another item plays, even if the last one was paused.
        setCurrent((last) => (last.index === index ? last : { index, isPaused: false }));
      },
      { root, rootMargin: "-50% 0px" },
    );
    for (const card of cards) observer.observe(card);
    return () => observer.disconnect();
  }, [items]);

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
          isPaused={index === current.index && current.isPaused}
          onTap={togglePause}
        />
      ))}
    </div>
  );
}

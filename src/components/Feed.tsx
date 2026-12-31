"use client";

import { useEffect, useRef, useState } from "react";
import { useFeedSteps } from "@/components/useFeedSteps";
import { VideoCard } from "@/components/VideoCard";
import { type FeedItem, itemKey } from "@/lib/feed-item";

/** The feed, one full-screen item at a time. */
export function Feed({ items }: { items: FeedItem[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  useFeedSteps(scroller);

  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const cards = [...root.children];
    // The current item is the one that covers the middle of the screen.
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.findLast(({ isIntersecting }) => isIntersecting);
        if (entry) setCurrent(cards.indexOf(entry.target));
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
          isCurrent={index === current}
          isNear={Math.abs(index - current) <= 1}
        />
      ))}
    </div>
  );
}

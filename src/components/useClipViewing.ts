"use client";

import { useCallback, useEffect, useRef } from "react";
import { ClipEventQueue } from "@/lib/clip-event-queue";
import { type ClipViewing, startViewing } from "@/lib/clip-viewing";
import type { FeedItem } from "@/lib/feed-item";

/** Outlives the feed, so that events still go out after a move to another page of the app. */
const queue = new ClipEventQueue();

/**
 * Records how the user views the clips that come on screen. `item` is the one on screen now.
 * Returns the functions to call when that clip has played on, and when the user has used its buttons
 * or its link. They always stay the same.
 */
export function useClipViewing(item: FeedItem | undefined, isPageVisible: boolean) {
  /** Null while no clip is on screen. */
  const viewing = useRef<ClipViewing | null>(null);
  const clipId = item?.kind === "clip" ? item.clipId : null;

  useEffect(() => {
    if (viewing.current && viewing.current.clipId !== clipId) {
      viewing.current.swipeAway();
      viewing.current = null;
    }
    // The background doesn't end a viewing, but a page opened there hasn't been seen yet.
    if (clipId === null || viewing.current || !isPageVisible) return;
    // Not right away, because in development React runs each effect twice when the feed appears.
    const timer = setTimeout(() => {
      viewing.current = startViewing(clipId, (event) => queue.add(event));
    });
    return () => clearTimeout(timer);
  }, [clipId, isPageVisible]);

  useEffect(() => {
    const leave = () => {
      viewing.current?.leave();
      viewing.current = null;
    };
    const onPageHide = () => {
      leave();
      queue.sendBeforeLeaving();
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      // A filter or a link inside the app has removed the feed.
      leave();
    };
  }, []);

  useEffect(() => {
    // A phone can stop the queue's timer in the background, which is where "Watch full video" puts the page.
    if (!isPageVisible) void queue.send();
  }, [isPageVisible]);

  const addProgress = useCallback<ClipViewing["addProgress"]>((seconds, isRoundOver) => {
    viewing.current?.addProgress(seconds, isRoundOver);
  }, []);
  const addFeedback = useCallback<ClipViewing["addFeedback"]>((feedback) => {
    viewing.current?.addFeedback(feedback);
  }, []);
  return { addProgress, addFeedback };
}
